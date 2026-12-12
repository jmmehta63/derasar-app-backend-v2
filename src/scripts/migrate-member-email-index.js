require('dotenv').config();
const mongoose = require('mongoose');

const run = async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI must be configured.');
  }

  await mongoose.connect(process.env.MONGODB_URI);
  const users = mongoose.connection.collection('users');
  let indexes = [];
  try {
    indexes = await users.indexes();
  } catch (error) {
    if (error.codeName !== 'NamespaceNotFound') throw error;
  }

  for (const index of indexes) {
    if (index.name !== '_id_' && index.key.email === 1) {
      await users.dropIndex(index.name);
    }
  }

  await users.createIndex(
    { email: 1 },
    {
      name: 'email_1',
      unique: true,
      partialFilterExpression: { email: { $type: 'string' } }
    }
  );
  console.log('Updated the users email index to allow Member accounts without email.');
};

run()
  .catch((error) => {
    console.error('Unable to migrate the users email index:', error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
