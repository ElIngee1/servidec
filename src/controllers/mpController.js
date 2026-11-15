const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const MP_CLIENT_ID = process.env.MP_CLIENT_ID;
const MP_CLIENT_SECRET = process.env.MP_CLIENT_SECRET;
const MP_REDIRECT_URI = process.env.MP_REDIRECT_URI;
const APP_URL = process.env.APP_URL || 'https://servidec.onrender.com';

// 1. Generar URL de autorización OAuth para el Prestador
const getConnectUrl = (req, res) => {
  const userId = req.user.idusers || req.user.id;
  if (!MP_CLIENT_ID || !MP_REDIRECT_URI) {
    return res.status(500).json({ ok: false, mensaje: 'Faltan variables MP_CLIENT_ID o MP_REDIRECT_URI en el servidor.' });
  }

  const state = Buffer.from(JSON.stringify({ userId })).toString('base64');
  const url = `https://auth.mercadopago.com/authorization?client_id=${MP_CLIENT_ID}&response_type=code&platform_id=mp&state=${encodeURIComponent(state)}&redirect_uri=${encodeURIComponent(MP_REDIRECT_URI)}`;

  return res.json({ ok: true, url });
};

// 2. Callback de Mercado Pago tras autorizar la cuenta
const oauthCallback = async (req, res) => {
  const { code, state } = req.query;
  if (!code || !state) {
    return res.redirect(`${APP_URL}/?mp_status=error`);
  }

  try {
    const decodedState = JSON.parse(Buffer.from(state, 'base64').toString('utf8'));
    const userId = Number(decodedState.userId);

    const tokenRes = await fetch('https://api.mercadopago.com/oauth/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        client_secret: MP_CLIENT_SECRET,
        client_id: MP_CLIENT_ID,
        grant_type: 'authorization_code',
        code,
        redirect_uri: MP_REDIRECT_URI
      })
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      console.error('Error OAuth MP:', tokenData);
      return res.redirect(`${APP_URL}/?mp_status=error`);
    }

    await prisma.users.update({
      where: { idusers: userId },
      data: {
        mp_user_id: String(tokenData.user_id),
        mp_access_token: tokenData.access_token,
        mp_refresh_token: tokenData.refresh_token || null
      }
    });

    return res.redirect(`${APP_URL}/?mp_status=connected`);
  } catch (error) {
    console.error('Excepción en oauthCallback:', error);
    return res.redirect(`${APP_URL}/?mp_status=error`);
  }
};

// 3. Consultar si el usuario logueado tiene Mercado Pago vinculado
const getMpStatus = async (req, res) => {
  try {
    const userId = req.user.idusers || req.user.id;
    const user = await prisma.users.findUnique({
      where: { idusers: Number(userId) },
      select: { mp_user_id: true, mp_access_token: true }
    });

    const connected = Boolean(user && user.mp_access_token);
    return res.json({
      ok: true,
      connected,
      mp_user_id: user?.mp_user_id || null
    });
  } catch (error) {
    console.error('Error en getMpStatus:', error);
    return res.status(500).json({ ok: false, mensaje: 'Error al verificar cuenta de Mercado Pago.' });
  }
};

// 4. Crear preferencia Checkout Pro con Split 90% Prestador / 10% Servidec
const createPreference = async (req, res) => {
  try {
    const clientId = Number(req.user.idusers || req.user.id);
    const { service_id, address } = req.body;

    const service = await prisma.services.findUnique({
      where: { idservices: Number(service_id) },
      include: { users: true }
    });

    if (!service) {
      return res.status(404).json({ ok: false, mensaje: 'Servicio no encontrado.' });
    }

    const provider = service.users;
    if (!provider || !provider.mp_access_token) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Este prestador aún no vinculó su cuenta de Mercado Pago para recibir cobros.'
      });
    }

    const totalAmount = Number(service.price);
    const marketplaceFee = Number((totalAmount * 0.10).toFixed(2));

    // Crear la solicitud en estado PENDING antes de ir a pagar
    const newRequest = await prisma.requests.create({
      data: {
        client_id: clientId,
        provider_id: provider.idusers,
        service_id: service.idservices,
        status: 'PENDING',
        address: address || 'Domicilio del cliente',
        details: 'Pago iniciado mediante Mercado Pago Checkout Pro'
      }
    });

    const preferencePayload = {
      items: [
        {
          id: String(service.idservices),
          title: `${service.title} - Servidec`,
          quantity: 1,
          currency_id: 'ARS',
          unit_price: totalAmount
        }
      ],
      marketplace_fee: marketplaceFee,
      external_reference: String(newRequest.idrequest),
      back_urls: {
        success: `${APP_URL}/?payment_status=success`,
        failure: `${APP_URL}/?payment_status=failure`,
        pending: `${APP_URL}/?payment_status=pending`
      },
      auto_return: 'approved',
      notification_url: `${APP_URL}/api/mp/webhook`
    };

    // Se crea la preferencia usando el access_token del PRESTADOR (vendedor)
    const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${provider.mp_access_token}`
      },
      body: JSON.stringify(preferencePayload)
    });

    const mpData = await mpRes.json();
    if (!mpRes.ok || !mpData.init_point) {
      console.error('Error creando preferencia MP:', mpData);
      return res.status(400).json({
        ok: false,
        mensaje: mpData.message || 'Error al generar el link de pago en Mercado Pago.'
      });
    }

    // Registrar el pago pendiente en la tabla payments
    await prisma.payments.create({
      data: {
        request_id: newRequest.idrequest,
        amount: totalAmount,
        payment_method: 'MERCADOPAGO',
        payment_status: 'PENDING',
        mercadopago_preference_id: mpData.id
      }
    });

    return res.json({
      ok: true,
      init_point: mpData.init_point,
      request_id: newRequest.idrequest
    });
  } catch (error) {
    console.error('Excepción en createPreference:', error);
    return res.status(500).json({ ok: false, mensaje: 'Error interno al crear la preferencia de pago.' });
  }
};

// 5. Webhook para confirmar pago aprobado automáticamente
const webhook = async (req, res) => {
  try {
    const paymentId = req.body?.data?.id || req.query?.['data.id'] || req.query?.id;
    const topic = req.body?.type || req.query?.topic || req.query?.type;

    if (topic === 'payment' && paymentId) {
      // Buscar el pago en MP usando el token de algún prestador vinculado
      const providers = await prisma.users.findMany({
        where: { mp_access_token: { not: null } },
        select: { mp_access_token: true }
      });

      for (const prov of providers) {
        const payRes = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
          headers: { 'Authorization': `Bearer ${prov.mp_access_token}` }
        });
        if (payRes.ok) {
          const paymentInfo = await payRes.json();
          const requestId = Number(paymentInfo.external_reference);

          if (requestId && paymentInfo.status === 'approved') {
            await prisma.payments.updateMany({
              where: { request_id: requestId },
              data: {
                payment_status: 'PAID',
                mercadopago_payment_id: String(paymentId)
              }
            });
          }
          break;
        }
      }
    }

    return res.sendStatus(200);
  } catch (error) {
    console.error('Error en webhook MP:', error);
    return res.sendStatus(200);
  }
};

module.exports = {
  getConnectUrl,
  oauthCallback,
  getMpStatus,
  createPreference,
  webhook
};