(() => {
  'use strict';

  const maxBytes = 2 * 1024 * 1024;
  const maxSide = 1600;
  const formats = new Set(['image/png', 'image/jpeg', 'image/webp']);

  function encode(canvas, quality) {
    return new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
  }

  async function compress(file, {maxBytes:byteLimit=maxBytes,maxSide:sideLimit=maxSide} = {}) {
    if (!file.size) throw Error('Файл пуст');
    if (file.type ? !formats.has(file.type) : !/\.(?:png|jpe?g|webp)$/i.test(file.name)) {
      throw Error('Поддерживаются только PNG, JPG и WebP');
    }

    let image;
    try {
      image = await createImageBitmap(file);
    } catch {
      throw Error('Браузер не смог открыть картинку. Возможно, файл повреждён.');
    }

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    try {
      if (!context) throw Error('Браузер не смог подготовить картинку');
      let scale = Math.min(1, sideLimit / Math.max(image.width, image.height));
      for (let attempt = 0; attempt < 8; attempt++) {
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        for (const quality of [.88, .72, .55]) {
          const compressed = await encode(canvas, quality);
          if (compressed?.size && compressed.size <= byteLimit) return compressed;
        }
        scale *= .75;
      }
      throw Error('Браузер не смог сжать изображение до допустимого размера');
    } finally {
      image.close();
    }
  }

  function asBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = () => reject(Error('Не удалось прочитать подготовленную картинку'));
      reader.readAsDataURL(blob);
    });
  }

  window.PoliceNewsCover = async (file, options) => asBase64(await compress(file,options));
})();
