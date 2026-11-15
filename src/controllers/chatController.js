const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Verifica que el usuario sea cliente o prestador de la solicitud y devuelve/crea el chat
async function getOrCreateAuthorizedChat(requestId, userId) {
  const request = await prisma.requests.findUnique({
    where: { idrequest: Number(requestId) }
  });

  if (!request) return { error: 'Solicitud no encontrada', status: 404 };
  if (request.client_id !== userId && request.provider_id !== userId) {
    return { error: 'No tenés permiso para acceder a este chat', status: 403 };
  }

  let chat = await prisma.chats.findUnique({
    where: { request_id: Number(requestId) }
  });

  if (!chat) {
    chat = await prisma.chats.create({
      data: { request_id: Number(requestId) }
    });
  }

  return { chat };
}

const getMessages = async (req, res) => {
  try {
    const userId = Number(req.user.idusers || req.user.id);
    const { requestId } = req.params;

    const auth = await getOrCreateAuthorizedChat(requestId, userId);
    if (auth.error) return res.status(auth.status).json({ ok: false, mensaje: auth.error });

    const messages = await prisma.messages.findMany({
      where: { chat_id: auth.chat.idchat },
      include: {
        users: { select: { idusers: true, name: true, lastname: true } }
      },
      orderBy: { created_at: 'asc' }
    });

    return res.json({ ok: true, messages });
  } catch (error) {
    console.error('Error en getMessages:', error);
    return res.status(500).json({ ok: false, mensaje: 'Error al cargar mensajes' });
  }
};

const sendMessage = async (req, res) => {
  try {
    const userId = Number(req.user.idusers || req.user.id);
    const { requestId } = req.params;
    const text = (req.body.message || '').trim();

    if (!text) return res.status(400).json({ ok: false, mensaje: 'El mensaje está vacío' });

    const auth = await getOrCreateAuthorizedChat(requestId, userId);
    if (auth.error) return res.status(auth.status).json({ ok: false, mensaje: auth.error });

    const newMessage = await prisma.messages.create({
      data: {
        chat_id: auth.chat.idchat,
        sender_id: userId,
        message: text
      },
      include: {
        users: { select: { idusers: true, name: true, lastname: true } }
      }
    });

    return res.json({ ok: true, message: newMessage });
  } catch (error) {
    console.error('Error en sendMessage:', error);
    return res.status(500).json({ ok: false, mensaje: 'Error al enviar mensaje' });
  }
};

module.exports = { getMessages, sendMessage };