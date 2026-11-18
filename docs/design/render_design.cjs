/* Reproducible local PlantUML rendering. */
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const jar = process.argv[2];
if (!jar || !fs.existsSync(jar)) throw new Error('Usage: node docs/design/render_design.cjs <plantuml.jar>');
const sources = ['arch','class','sequence'].flatMap(dir => fs.readdirSync(path.join(__dirname,dir)).filter(f=>f.endsWith('.puml')).map(f=>path.join(__dirname,dir,f)));
for (const format of ['svg','png']) {
 const result = spawnSync('java',['-jar',path.resolve(jar),'-charset','UTF-8',`-t${format}`,...sources],{stdio:'inherit'});
 if (result.error) throw result.error;
 if (result.status !== 0) process.exit(result.status || 1);
}
console.log(`Rendered ${sources.length} sources as SVG and PNG.`);
