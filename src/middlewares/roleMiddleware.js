const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    // 1. Verificar si el usuario ya pasó por checkAuth
    if (!req.user || !req.user.role) {
      return res.status(401).json({
        ok: false,
        mensaje: 'No autorizado. Se requiere autenticación previa'
      });
    }

    // 2. Verificar si el rol del usuario está permitido
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        ok: false,
        mensaje: `Acceso denegado. Se requiere uno de los siguientes roles: [${allowedRoles.join(', ')}]`
      });
    }

    // 3. Si tiene permiso, continua hacia el controlador
    next();
  };
};

module.exports = { authorizeRoles };