const titles = {
  400: 'Revisa los datos', 403: 'Acceso restringido', 404: 'Página no encontrada',
  409: 'La operación requiere revisión', 413: 'Archivo demasiado grande',
  429: 'Demasiadas solicitudes', 500: 'No se pudo completar la operación',
  503: 'Servicio temporalmente no disponible'
};
function pageError(res, status, message = 'El recurso solicitado no está disponible.') {
  return res.status(status).render('login-error', {
    status, message, title: titles[status] || titles[500],
    returnUrl: res.locals?.user ? '/resumen' : '/'
  });
}
module.exports = {pageError};
