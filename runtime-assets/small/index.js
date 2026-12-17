import pkg from './package.json' with { type: 'json' };

export default {
  name: pkg.name,
  version: pkg.version,
  directory: 'small',
  det: new URL('./det.onnx', import.meta.url).href,
  rec: new URL('./rec.onnx', import.meta.url).href,
  dictionary: new URL('./dictionary.json', import.meta.url).href,
};
