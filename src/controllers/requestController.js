/* eslint-env node */
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// 1. Obtener todas las categorías
const getCategories = async (req, res) => {
  try {
    let categories = await prisma.categories.findMany();

    if (categories.length === 0) {
      
      await prisma.categories.createMany({
        data: [
          { name: 'Plomería', description: 'Reparación de cañerías, grifería y destapaciones' },
          { name: 'Electricidad', description: 'Instalaciones eléctricas, tableros y urgencias' },
          { name: 'Gasista', description: 'Instalación y reparación de artefactos a gas' },
          { name: 'Cerrajería', description: 'Apertura de puertas y cambio de cerraduras 24hs' },
          { name: 'Aire Acondicionado', description: 'Instalación, carga de gas y mantenimiento' },
          { name: 'Otros', description: 'Otro tipo de rubro' }
        ]
      });
      categories = await prisma.categories.findMany();
    }

    if (!categories.some(c => c.name === 'Otros')) {
  await prisma.categories.create({
    data: { name: 'Otros', description: 'Otro tipo de rubro' }
  });
  categories = await prisma.categories.findMany();
}
    res.json({ ok: true, categories });
  } catch (error) {
    console.error(error);
    res.status(500).json({ ok: false, mensaje: 'Error al obtener categorías' });
  }
};

// 2. Crear solicitud y retener pago en custodia de Servidec
const createRequest = async (req, res) => {
  try {
    const clientId = req.user.idusers || req.user.id;
    const { service_id, scheduled_date, address, details, payment_method } = req.body;

    const service = await prisma.services.findUnique({
      where: { idservices: Number(service_id) },
      include: { users: true }
    });

    if (!service) {
      return res.status(404).json({ ok: false, mensaje: 'Servicio no encontrado' });
    }

    if (Number(service.provider_id) === Number(clientId)) {
      return res.status(400).json({ ok: false, mensaje: 'No podés contratar tu propio servicio. Iniciá sesión como Cliente.' });
    }

    const metodo = payment_method || 'MERCADOPAGO';

    const newRequest = await prisma.requests.create({
      data: {
        client_id: Number(clientId),
        provider_id: service.provider_id,
        service_id: service.idservices,
        scheduled_date: scheduled_date ? new Date(scheduled_date) : new Date(),
        address: address || 'Domicilio del cliente',
        details: details || '',
        status: 'PENDING',
        payments: {
          create: {
            amount: service.price,
            payment_method: metodo,
            payment_status: 'PENDING', // Queda retenido en custodia hasta COMPLETED
            mercadopago_preference_id: `SERVIDEC-ESCROW-${Date.now()}`
          }
        }
      },
      include: {
        services: true,
        payments: true
      }
    });

    res.status(201).json({
      ok: true,
      mensaje: 'Transferencia registrada en custodia de Servidec',
      request: newRequest
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ ok: false, mensaje: 'Error al crear la solicitud' });
  }
};

// 3. Listar mis solicitudes filtradas por rol
const getMyRequests = async (req, res) => {
  try {
    const userId = Number(req.user.idusers || req.user.id);
    const userRole = req.user.role;

    const whereClause = userRole === 'PROVIDER'
      ? { provider_id: userId }
      : { client_id: userId };

    const requests = await prisma.requests.findMany({
      where: whereClause,
      include: {
        services: true,
        payments: true,
        users_requests_client_idTousers: {
          select: { idusers: true, name: true, lastname: true, phone: true }
        },
        users_requests_provider_idTousers: {
          select: { idusers: true, name: true, lastname: true, phone: true }
        }
      },
      orderBy: { created_at: 'desc' }
    });

    res.json({ ok: true, requests });
  } catch (error) {
    console.error(error);
    res.status(500).json({ ok: false, mensaje: 'Error al obtener solicitudes' });
  }
};

// 4. Actualizar estado y liberar el 90% al prestador (10% comisión Servidec) al completar
const updateRequestStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const updated = await prisma.requests.update({
      where: { idrequest: Number(id) },
      data: { status },
      include: { payments: true }
    });

    if (status === 'COMPLETED') {
      if (updated.payments) {
        await prisma.payments.update({
          where: { request_id: updated.idrequest },
          data: {
            payment_status: 'PAID',
            mercadopago_payment_id: `MP-90PCT-${Date.now()}`
          }
        });
      }

      await prisma.users.update({
        where: { idusers: updated.provider_id },
        data: { completed_jobs_count: { increment: 1 } }
      });
    }

    res.json({
      ok: true,
      mensaje: `Estado actualizado a ${status}`,
      request: updated
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ ok: false, mensaje: 'Error al actualizar estado' });
  }
};

module.exports = {
  getCategories,
  createRequest,
  getMyRequests,
  updateRequestStatus
};