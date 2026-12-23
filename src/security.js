// Fachada de compatibilidad para consumidores existentes.
module.exports={
 ...require('./validators/identity'),
 ...require('./utils/async-route'),
 ...require('./middleware/request-security'),
 ...require('./validators/image')
};
