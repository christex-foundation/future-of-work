import mysql from 'mysql2/promise';

const sql = process.argv[2];

if (!sql) {
  console.error('Pass one SQL statement.');
  process.exit(2);
}

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error('DATABASE_URL is not set.');
  process.exit(2);
}

const url = new URL(databaseUrl);
const connection = await mysql.createConnection({
  host: url.hostname,
  port: url.port ? Number(url.port) : 3306,
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database: url.pathname.replace(/^\//, ''),
});

try {
  const [rows] = await connection.query(sql);
  process.stdout.write(`${JSON.stringify(rows)}\n`);
} finally {
  await connection.end();
}
