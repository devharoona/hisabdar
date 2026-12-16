// One-time migration. Keep the login identity unique, allow duplicate display names.
const mongoose = require('mongoose');
const assert = require('node:assert/strict');
require('dotenv').config();

async function migrate() {
  await mongoose.connect(process.env.MONGO_URI, {autoIndex:false,autoCreate:false});
  const users = mongoose.connection.collection('users');
  const indexes = await users.indexes();
  const emailIndex = i => i.unique && i.key.email===1 && Object.keys(i.key).length===1;
  assert.ok(indexes.some(emailIndex), 'Missing unique login email index');
  const old = indexes.find(i => i.name === 'businessName_1');
  if (old?.unique) {
    assert.deepEqual(old.key,{businessName:1});
    await users.dropIndex(old.name);
  }
  const after = await users.indexes();
  assert.ok(after.some(emailIndex));
  assert.ok(!after.some(i=>i.key.businessName && i.unique));
  console.log('Business names can repeat. Email uniqueness verified.');
}
migrate().catch(e=>{console.error(e.name,e.code);process.exitCode=1}).finally(()=>mongoose.disconnect());
