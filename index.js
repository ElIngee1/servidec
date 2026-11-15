const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Importar Rutas
const userRoutes = require('./src/routes/userRoutes');
const authRoutes = require('./src/routes/authRoutes'); // 👈 Se agregó "src/"
const serviceRoutes = require('./src/routes/serviceRoutes');
const requestRoutes = require('./src/routes/requestRoutes');
const mpRoutes = require('./src/routes/mpRoutes');
const chatRoutes = require('./src/routes/chatRoutes');

// Vincular Rutas Principales
app.use('/api/auth', authRoutes);
app.use('/api/servicios', serviceRoutes);
app.use('/api/usuarios', userRoutes);
app.use('/api/mp', mpRoutes);
app.use('/api/solicitudes', requestRoutes);
app.use('/api/chat', chatRoutes);

// Arrancar Servidor
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Servidor de SERVIDEC corriendo en http://localhost:${PORT}`);
});