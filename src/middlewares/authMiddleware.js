const jwt = require('jsonwebtoken');

const checkAuth = (req, res, next) => {
  // 1. Extraer el header Authorization ("Bearer TOKEN_AQUI")
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      ok: false,
      mensaje: 'Acceso denegado. No se proporcionó un token válido.'
    });
  }

  // 2. Limpiar el string para quedarnos solo con el hash del token
  const token = authHeader.split(' ')[1];

  try {
    // 3. Verificar que el token sea válido usando la clave secreta
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secretkey');

    // 4. Guardar los datos del usuario decodificado en req.user
    req.user = decoded;

    // 5. ¡Pase libre al siguiente middleware o controlador!
    next();
  } catch (error) {
    return res.status(401).json({
      ok: false,
      mensaje: 'Token inválido o expirado'
    });
  }
};

module.exports = { checkAuth };