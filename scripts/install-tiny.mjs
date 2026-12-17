import { resolve } from 'node:path';
import { copyTiny, defaultOutput } from './models.mjs';

const project = process.env.npm_config_local_prefix || process.env.INIT_CWD;
if (
    project &&
    resolve(project) !== process.cwd() &&
    process.env.npm_config_global !== 'true' &&
    process.env.npm_command !== 'exec'
) {
    await copyTiny(resolve(project, defaultOutput), false);
}