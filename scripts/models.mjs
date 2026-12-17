import { constants, copyFile, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

export const defaultOutput = 'public/img-text-selection';

export async function copyTiny(output, overwrite = true) {
    const require = createRequire(import.meta.url);
    const source = dirname(require.resolve('img-text-selection-model-tiny/package.json'));
    const directory = resolve(output, 'tiny');
    await mkdir(directory, { recursive: true });
    for (const file of ['det.onnx', 'rec.onnx', 'dictionary.json']) {
        try {
            await copyFile(
                resolve(source, file),
                resolve(directory, file),
                overwrite ? 0 : constants.COPYFILE_EXCL,
            );
        } catch (error) {
            if (overwrite || error.code !== 'EEXIST') throw error;
        }
    }
    console.log(`PP-OCRv6 tiny: ${directory}`);
}

const revisions = {
    tiny: {
        det: '2ba1506c0380b8f0b03dd142459aac66d4421f6c',
        rec: '2612ab37152ae0a677521bae4e1e3d4fb4cf7c30',
    },
    small: {
        det: '28fe5895c24fd108c19eb3e8479f4ab385fbfc62',
        rec: 'b8f84f0b80c529de40b4fbb3544b84fa7233a513',
    },
};

async function download(repository, revision, file) {
    const url = `https://huggingface.co/PaddlePaddle/${repository}/resolve/${revision}/${file}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`下载失败 (${response.status}): ${url}`);
    return Buffer.from(await response.arrayBuffer());
}

function yamlString(value) {
    const scalar = value.replace(/[\t ]+$/, '');
    if (scalar.startsWith('"')) return JSON.parse(scalar);
    if (scalar.startsWith("'")) return scalar.slice(1, -1).replaceAll("''", "'");
    return scalar;
}

function dictionaryFromInferenceYaml(yaml) {
    const lines = yaml.replaceAll('\r\n', '\n').split('\n');
    const postProcess = lines.findIndex((line) => /^PostProcess:\s*$/.test(line));
    const characterDict = lines
        .slice(postProcess + 1)
        .findIndex((line) => /^\s{2}character_dict:\s*$/.test(line));
    if (postProcess < 0 || characterDict < 0) throw new Error('inference.yml 缺少字符字典');
    const dictionary = [];
    for (const line of lines.slice(postProcess + characterDict + 2)) {
        if (/^[a-z]\w*:\s*/i.test(line)) break;
        const match = line.match(/^ {2}-(?: |$)(.*)$/);
        if (match) dictionary.push(yamlString(match[1]));
    }
    if (!dictionary.length) throw new Error('inference.yml 字符字典为空');
    return dictionary;
}

export async function downloadModel(size, output) {
    const revision = revisions[size];
    const directory = resolve(output, size);
    console.log(`Downloading PP-OCRv6 ${size}…`);
    const [det, rec, yaml] = await Promise.all([
        download(`PP-OCRv6_${size}_det_onnx`, revision.det, 'inference.onnx'),
        download(`PP-OCRv6_${size}_rec_onnx`, revision.rec, 'inference.onnx'),
        download(`PP-OCRv6_${size}_rec_onnx`, revision.rec, 'inference.yml'),
    ]);
    const dictionary = dictionaryFromInferenceYaml(yaml.toString('utf8'));
    await mkdir(directory, { recursive: true });
    await Promise.all([
        writeFile(resolve(directory, 'det.onnx'), det),
        writeFile(resolve(directory, 'rec.onnx'), rec),
        writeFile(resolve(directory, 'dictionary.json'), `${JSON.stringify(dictionary)}\n`),
    ]);
    console.log(`Saved PP-OCRv6 ${size} to ${directory}`);
}