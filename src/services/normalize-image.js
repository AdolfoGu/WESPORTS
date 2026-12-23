const sharp = require('sharp');
const {safeImageName} = require('../validators/image');
const {BusinessError} = require('../errors/business-error');
async function normalizeImage(file, maxBytes) {
  const ext = file && safeImageName(file.buffer, file.mimetype);
  if (!ext) throw new BusinessError(400, 'Selecciona una imagen JPEG o PNG válida.');
  try {
    const image = sharp(file.buffer, {limitInputPixels: 16000000, failOn: 'warning'});
    const meta = await image.metadata();
    if (meta.format !== (ext === '.jpg' ? 'jpeg' : 'png') || (meta.pages || 1) > 1)
      throw Error('Formato incompatible');
    const buffer = await image.rotate().toBuffer();
    if (buffer.length > maxBytes) throw Error('Imagen demasiado grande');
    return {...file, buffer, size: buffer.length, ext};
  } catch {
    throw new BusinessError(400, 'Revisa la imagen: debe ser un JPEG o PNG estático válido, de hasta 16 megapíxeles y dentro del límite de carga.');
  }
}
module.exports = {normalizeImage};
