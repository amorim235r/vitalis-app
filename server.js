const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

let dbType = 'sqlite';
let pool; // For Postgres
let sqliteDb; // For SQLite

if (process.env.DATABASE_URL) {
    const { Pool } = require('pg');
    pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: false }
    });
    dbType = 'postgres';
    console.log("Connected to PostgreSQL.");
} else {
    const sqlite3 = require('sqlite3').verbose();
    const dbPath = path.resolve(__dirname, 'database.sqlite');
    sqliteDb = new sqlite3.Database(dbPath, (err) => {
        if (err) console.error("Database connection error:", err);
        else console.log("Connected to SQLite database.");
    });
    dbType = 'sqlite';
}

// Unified Query Helper
async function dbQuery(sql, params = []) {
    if (dbType === 'postgres') {
        // Convert ? to $1, $2, etc for PG
        let i = 1;
        const pgSql = sql.replace(/\?/g, () => `$${i++}`);
        const result = await pool.query(pgSql, params);
        return { 
            rows: result.rows, 
            row: result.rows[0], 
            lastID: result.rows[0]?.id, 
            changes: result.rowCount 
        };
    } else {
        return new Promise((resolve, reject) => {
            const isSelect = sql.trim().toUpperCase().startsWith('SELECT');
            const method = isSelect ? 'all' : 'run';
            sqliteDb[method](sql, params, function(err, rows) {
                if (err) reject(err);
                else resolve({ 
                    rows: rows || [], 
                    row: rows ? rows[0] : null, 
                    lastID: this.lastID, 
                    changes: this.changes 
                });
            });
        });
    }
}

// Initialize Tables
async function initDb() {
    const userTable = dbType === 'postgres' 
        ? `CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, email TEXT UNIQUE, password TEXT)`
        : `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE, password TEXT)`;
    
    const dataTable = dbType === 'postgres'
        ? `CREATE TABLE IF NOT EXISTS user_data (user_id INTEGER PRIMARY KEY, app_state TEXT)`
        : `CREATE TABLE IF NOT EXISTS user_data (user_id INTEGER PRIMARY KEY, app_state TEXT, FOREIGN KEY(user_id) REFERENCES users(id))`;

    await dbQuery(userTable);
    await dbQuery(dataTable);
}
initDb();

// Register Endpoint
app.post('/api/register', async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: "Email e senha obrigatórios." });

    try {
        const sql = dbType === 'postgres' 
            ? "INSERT INTO users (email, password) VALUES (?, ?) RETURNING id"
            : "INSERT INTO users (email, password) VALUES (?, ?)";
        const result = await dbQuery(sql, [email, password]);
        res.json({ message: "Usuário criado com sucesso!", userId: result.lastID });
    } catch (err) {
        if (err.message.includes("UNIQUE")) return res.status(400).json({ error: "E-mail já está em uso." });
        res.status(500).json({ error: err.message });
    }
});

// Login Endpoint
app.post('/api/login', async (req, res) => {
    const { email, password } = req.body;
    try {
        const result = await dbQuery("SELECT id, email FROM users WHERE email = ? AND password = ?", [email, password]);
        if (!result.row) return res.status(401).json({ error: "E-mail ou senha incorretos." });
        res.json({ message: "Login bem-sucedido!", user: result.row });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Update Account Endpoint
app.post('/api/updateAccount', async (req, res) => {
    const { userId, email, password } = req.body;
    if (!userId) return res.status(401).json({ error: "Não autorizado" });

    let updates = [];
    let params = [];
    if (email) {
        updates.push("email = ?");
        params.push(email);
    }
    if (password) {
        updates.push("password = ?");
        params.push(password);
    }

    if (updates.length === 0) return res.status(400).json({ error: "Nenhum dado fornecido." });

    params.push(userId);
    try {
        const result = await dbQuery(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);
        if (result.changes === 0) return res.status(404).json({ error: "Usuário não encontrado." });
        res.json({ success: true, message: "Dados atualizados com sucesso!" });
    } catch (err) {
        if (err.message.includes("UNIQUE")) return res.status(400).json({ error: "Este e-mail já está em uso." });
        res.status(500).json({ error: err.message });
    }
});

// Sync Data Endpoint (Save)
app.post('/api/sync', async (req, res) => {
    const { userId, appState } = req.body;
    if (!userId) return res.status(401).json({ error: "Não autorizado" });

    const stateJson = JSON.stringify(appState);

    try {
        if (dbType === 'postgres') {
            await dbQuery(`INSERT INTO user_data (user_id, app_state) VALUES (?, ?) 
                           ON CONFLICT(user_id) DO UPDATE SET app_state = EXCLUDED.app_state`, 
                           [userId, stateJson]);
        } else {
            await dbQuery(`INSERT INTO user_data (user_id, app_state) VALUES (?, ?)
                           ON CONFLICT(user_id) DO UPDATE SET app_state = ?`,
                           [userId, stateJson, stateJson]);
        }
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get Data Endpoint
app.get('/api/data/:userId', async (req, res) => {
    const userId = req.params.userId;
    try {
        const result = await dbQuery("SELECT app_state FROM user_data WHERE user_id = ?", [userId]);
        if (!result.row) return res.json({ appState: null });
        res.json({ appState: JSON.parse(result.row.app_state) });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.listen(PORT, () => {
    console.log(`Backend Server running on port ${PORT} (${dbType} mode)`);
});
