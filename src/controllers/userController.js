const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();
const jwt = require('jsonwebtoken');

const getUsers = async (req, res) => {
  try {
    const usuarios = await prisma.users.findMany({
      select: {
        idusers: true,
        name: true,
        lastname: true,
        email: true,
        role: true,
        created_at: true
      }
    });
    res.json({ ok: true, data: usuarios });
  } catch (error) {
    res.status(500).json({ ok: false, mensaje: 'Error al obtener usuarios', error: error.message });
  }
};

const registerUser = async (req, res) => {
  try {
    const { name, lastname, email, password, role, phone, location, latitude, longitude } = req.body;
    

    if (!name || !email || !password) {
      return res.status(400).json({ ok: false, mensaje: 'Nombre, email y contraseña son obligatorios' });
    }

    const existingUser = await prisma.users.findUnique({ where: { email } });

    if (existingUser) {
      return res.status(400).json({ ok: false, mensaje: 'El correo electrónico ya está registrado' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = await prisma.users.create({
      data: {
        name,
        lastname,
        email,
        password: hashedPassword,
        role: role || 'CLIENT',
        phone,
        location: location || null,
        latitude: latitude ? Number(latitude) : null,
        longitude: longitude ? Number(longitude) : null,
      },
      select: {
        idusers: true,
        name: true,
        lastname: true,
        email: true,
        role: true
      }
    });

    res.status(201).json({ ok: true, mensaje: 'Usuario registrado exitosamente', usuario: newUser });
  } catch (error) {
    res.status(500).json({ ok: false, mensaje: 'Error al registrar el usuario', error: error.message });
  }
};

const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await prisma.users.findUnique({ where: { email } });

    if (!user) {
      return res.status(400).json({ ok: false, mensaje: 'Credenciales inválidas' });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(400).json({ ok: false, mensaje: 'Credenciales inválidas' });
    }

    const { password: userPassword, ...userData } = user;

    const token = jwt.sign(
  { id: user.idusers, email: user.email, role: user.role },
  process.env.JWT_SECRET || 'servidec_secret_key_fallback',
  { expiresIn: '7d' }
);

    res.json({ ok: true, mensaje: 'Login exitoso', usuario: userData, token });
  } catch (error) {
    res.status(500).json({ ok: false, mensaje: 'Error al iniciar sesión', error: error.message });
  }
};

module.exports = { getUsers, registerUser, loginUser };