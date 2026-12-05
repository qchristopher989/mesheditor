const fs = require('fs');
const path = require('path');
const { getDiscoveredSkills } = require('./sync-skills');

const requiredSkillIds = [
  'head-sculpting',
  'facial-feature-sculpting',
  'organic-sculpting-workflow',
];

const skills = getDiscoveredSkills();
const byId = new Map(skills.map((skill) => [skill.id, skill]));
const errors = [];

for (const id of requiredSkillIds) {
  const skill = byId.get(id);
  if (!skill) {
    errors.push(`Missing required sculpting skill: ${id}`);
    continue;
  }
  if (!skill.enabled) errors.push(`Required sculpting skill is disabled: ${id}`);
  if (!skill.instructions || skill.instructions.trim().length < 500) {
    errors.push(`Sculpting skill has missing or incomplete instructions: ${id}`);
  }
}

const compiledPath = path.resolve(__dirname, '../src/builtInSkills.ts');
if (!fs.existsSync(compiledPath)) {
  errors.push('Generated skill registry is missing: src/builtInSkills.ts');
} else {
  const compiled = fs.readFileSync(compiledPath, 'utf8');
  for (const id of requiredSkillIds) {
    if (!compiled.includes(`"id": "${id}"`)) {
      errors.push(`Generated skill registry does not contain: ${id}`);
    }
  }
}

if (errors.length) {
  console.error('[verify-skills] FAILED');
  for (const error of errors) console.error(` - ${error}`);
  process.exit(1);
}

console.log(`[verify-skills] PASS: ${requiredSkillIds.length} required sculpting skills are present, enabled, and compiled (${skills.length} total skills discovered).`);
