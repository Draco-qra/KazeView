'use strict';
const fs = require('node:fs');
const path = require('node:path');

fs.writeFileSync(path.join(__dirname, 'build-info.json'), JSON.stringify({ builtAt: new Date().toISOString() }) + '\n');
