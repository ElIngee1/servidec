const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const createService = async (req, res) => {
  try {
    const  { title, description, price, category_id } = req.body;
    const provider_id = req.user.id; // Obtener el ID del proveedor desde el token JWT

    const newService = await prisma.services.create({
      data: {
        title,
        description,
        price,
        category_id,
        provider_id,
      },
    });

    res.status(201).json({
      ok: true,
      mensaje: 'Servicio creado exitosamente',
      service: newService,
    });
  } catch (error) {
    console.error('Error al crear el servicio:', error);
    res.status(500).json({
      ok: false,
      mensaje: 'Error interno del servidor',
      error: error.message
    });
  }
};

const getServices = async (req, res) => {
  try {
    const { search, category } = req.query;

    // Construcción dinámica de los filtros
    const whereClause = {};

    // HU-10: Filtrar por categoría
    if (category) {
      whereClause.category_id = Number(category);
    }

    // HU-09: Búsqueda por palabra clave en título o descripción
    if (search) {
      whereClause.OR = [
        { title: { contains: search } },
        { description: { contains: search } }
      ];
    }

    const services = await prisma.services.findMany({
      where: whereClause,
      include: {
        users: {
          select: { idusers: true, name: true, lastname: true, email: true, phone: true }
        }
      }
    });

    res.json({
      ok: true,
      total: services.length,
      servicios: services
    });
  } catch (error) {
    console.error('Error al obtener servicios:', error);
    res.status(500).json({
      ok: false,
      mensaje: 'Error al obtener servicios',
      error: error.message
    });
  }
};
const updateService = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, price } = req.body;

    const updatedService = await prisma.services.update({
      where: { idservices: Number(id) },
      data: { title, description, price }
    });

    res.json({ ok: true, mensaje: 'Servicio actualizado correctamente', servicio: updatedService });

    } catch (error) {
    res.status(500).json({ ok: false, mensaje: 'Error al actualizar el servicio', error: error.message });
  }
};
                const deleteService = async (req, res) => {
                    try {
                      const { id } = req.params;

                        await prisma.services.delete({
                            where: { idservices: Number(id) }
                        });

                        res.json({ ok: true, mensaje: 'Servicio eliminado correctamente' });

                      
                    } catch (error) {
                        console.error('Error al eliminar el servicio:', error);
                        res.status(500).json({ ok: false, mensaje: 'Error interno del servidor', error: error.message });
                    }
                };

                 module.exports = {
                            createService,
                            getServices,
                            updateService,
                            deleteService
                        };
