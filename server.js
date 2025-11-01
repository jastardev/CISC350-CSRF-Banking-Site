const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const path = require('path');

const app = express();
const PORT = 3000;
const DATABASE = 'bank.db';
const JWT_SECRET = 'your-secret-key-change-in-production'; // Change this in production
const JWT_COOKIE_NAME = 'authToken';

// Middleware
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser());

// Request logging middleware
app.use((req, res, next) => {
    const params = Object.keys(req.query).length > 0 ? req.query : 
                   Object.keys(req.body).length > 0 ? req.body : 
                   null;
    
    const logMessage = `/${req.path}${params ? ' - ' + JSON.stringify(params) : ''}`;
    console.log(logMessage);
    next();
});

// JWT middleware - extract and verify token, attach user to request
app.use((req, res, next) => {
    const token = req.cookies[JWT_COOKIE_NAME];
    
    if (token) {
        try {
            const decoded = jwt.verify(token, JWT_SECRET);
            req.user = decoded; // Attach user info to request
            res.locals.user = decoded; // Make available to templates
        } catch (err) {
            // Invalid token - clear cookie and continue
            res.clearCookie(JWT_COOKIE_NAME);
            req.user = null;
            res.locals.user = null;
        }
    } else {
        req.user = null;
        res.locals.user = null;
    }
    
    // Handle flash messages from query parameters
    if (req.query.flash) {
        res.locals.flash = [req.query.flash];
    } else {
        res.locals.flash = [];
    }
    
    next();
});

// Template engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Database initialization
function initDb() {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DATABASE, (err) => {
            if (err) {
                reject(err);
                return;
            }
        });

        db.serialize(() => {
            // Users table
            db.run(`CREATE TABLE IF NOT EXISTS users
                    (id INTEGER PRIMARY KEY AUTOINCREMENT,
                     username TEXT UNIQUE NOT NULL,
                     password TEXT NOT NULL,
                     balance REAL DEFAULT 1000.00)`);

            // Transactions table
            db.run(`CREATE TABLE IF NOT EXISTS transactions
                    (id INTEGER PRIMARY KEY AUTOINCREMENT,
                     from_user_id INTEGER,
                     to_user_id INTEGER,
                     amount REAL NOT NULL,
                     timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                     FOREIGN KEY (from_user_id) REFERENCES users (id),
                     FOREIGN KEY (to_user_id) REFERENCES users (id))`);

            // Check if users exist and create sample users
            db.get('SELECT COUNT(*) as count FROM users', (err, row) => {
                if (err) {
                    reject(err);
                    return;
                }

                if (row.count === 0) {
                    const users = [
                        ['alice', 'password123', 1500.00],
                        ['bob', 'password123', 1000.00],
                        ['charlie', 'password123', 500.00]
                    ];

                    const stmt = db.prepare('INSERT INTO users (username, password, balance) VALUES (?, ?, ?)');
                    
                    Promise.all(users.map(([username, password, balance]) => {
                        return bcrypt.hash(password, 10).then(hash => {
                            return new Promise((resolve, reject) => {
                                stmt.run([username, hash, balance], (err) => {
                                    if (err) reject(err);
                                    else resolve();
                                });
                            });
                        });
                    })).then(() => {
                        stmt.finalize();
                        resolve();
                    }).catch(reject);
                } else {
                    resolve();
                }
            });
        });
    });
}

// Helper function to get database connection
function getDb() {
    return new sqlite3.Database(DATABASE, (err) => {
        if (err) {
            console.error('Error opening database:', err);
        }
    });
}

// Helper function for database queries (promisified)
function dbGet(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
}

function dbAll(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

function dbRun(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function(err) {
            if (err) reject(err);
            else resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

// Login required middleware
function requireLogin(req, res, next) {
    if (!req.user || !req.user.userId) {
        return res.redirect('/login?flash=' + encodeURIComponent('Please log in to access this page.'));
    }
    next();
}

// Helper function to generate JWT token
function generateToken(user) {
    return jwt.sign(
        { userId: user.id, username: user.username },
        JWT_SECRET,
        { expiresIn: '24h' }
    );
}

// Helper function to redirect with flash message
function redirectWithFlash(res, url, message) {
    return res.redirect(url + '?flash=' + encodeURIComponent(message));
}

// Routes
app.get('/', (req, res) => {
    if (req.user && req.user.userId) {
        return res.redirect('/dashboard');
    }
    res.redirect('/login');
});

app.get('/login', (req, res) => {
    // If already logged in, redirect to dashboard
    if (req.user && req.user.userId) {
        return res.redirect('/dashboard');
    }
    res.render('login', { flash: res.locals.flash });
});

app.post('/login', async (req, res) => {
    const { username, password } = req.body;

    const db = getDb();
    try {
        const user = await dbGet(db, 'SELECT * FROM users WHERE username = ?', [username]);
        db.close();

        if (user && await bcrypt.compare(password, user.password)) {
            // Generate JWT token
            const token = generateToken(user);
            
            // Set JWT as HTTP-only cookie
            res.cookie(JWT_COOKIE_NAME, token, {
                httpOnly: true,
                secure: false, // Set to true in production with HTTPS
                maxAge: 24 * 60 * 60 * 1000 // 24 hours
            });
            
            return redirectWithFlash(res, '/dashboard', `Welcome, ${username}!`);
        } else {
            return res.render('login', { flash: ['Invalid username or password.'] });
        }
    } catch (err) {
        db.close();
        console.error('Login error:', err);
        return res.render('login', { flash: ['An error occurred. Please try again.'] });
    }
});

app.get('/logout', (req, res) => {
    res.clearCookie(JWT_COOKIE_NAME);
    redirectWithFlash(res, '/login', 'You have been logged out.');
});

app.get('/dashboard', requireLogin, async (req, res) => {
    const db = getDb();
    try {
        const user = await dbGet(db, 'SELECT * FROM users WHERE id = ?', [req.user.userId]);

        // Get recent transactions
        const transactions = await dbAll(db, `
            SELECT t.*, 
                   u1.username as from_username, 
                   u2.username as to_username
            FROM transactions t
            LEFT JOIN users u1 ON t.from_user_id = u1.id
            LEFT JOIN users u2 ON t.to_user_id = u2.id
            WHERE t.from_user_id = ? OR t.to_user_id = ?
            ORDER BY t.timestamp DESC
            LIMIT 10
        `, [req.user.userId, req.user.userId]);

        db.close();

        res.render('dashboard', { user, transactions, flash: res.locals.flash });
    } catch (err) {
        db.close();
        console.error('Dashboard error:', err);
        redirectWithFlash(res, '/login', 'An error occurred.');
    }
});

app.get('/transfer', requireLogin, async (req, res) => {
    const db = getDb();
    try {
        const user = await dbGet(db, 'SELECT * FROM users WHERE id = ?', [req.user.userId]);
        db.close();
        res.render('transfer', { user, flash: res.locals.flash });
    } catch (err) {
        db.close();
        console.error('Transfer page error:', err);
        redirectWithFlash(res, '/dashboard', 'An error occurred.');
    }
});

app.post('/transfer', requireLogin, async (req, res) => {
    const { recipient, amount } = req.body;
    const transferAmount = parseFloat(amount);

    const db = getDb();
    try {
        const user = await dbGet(db, 'SELECT * FROM users WHERE id = ?', [req.user.userId]);

        if (transferAmount <= 0 || isNaN(transferAmount)) {
            db.close();
            return res.render('transfer', { user, flash: ['Amount must be greater than 0.'] });
        }

        const fromUser = user;

        // Get recipient user
        const toUser = await dbGet(db, 'SELECT * FROM users WHERE username = ?', [recipient]);

        if (!toUser) {
            db.close();
            return res.render('transfer', { user, flash: ['Recipient not found.'] });
        }

        if (fromUser.id === toUser.id) {
            db.close();
            return res.render('transfer', { user, flash: ['Cannot transfer to yourself.'] });
        }

        if (fromUser.balance < transferAmount) {
            db.close();
            return res.render('transfer', { user, flash: ['Insufficient funds.'] });
        }

        // Perform transfer (intentionally vulnerable - no CSRF protection)
        const newFromBalance = fromUser.balance - transferAmount;
        const newToBalance = toUser.balance + transferAmount;

        await dbRun(db, 'UPDATE users SET balance = ? WHERE id = ?', [newFromBalance, fromUser.id]);
        await dbRun(db, 'UPDATE users SET balance = ? WHERE id = ?', [newToBalance, toUser.id]);

        // Record transaction
        await dbRun(db, `
            INSERT INTO transactions (from_user_id, to_user_id, amount)
            VALUES (?, ?, ?)
        `, [fromUser.id, toUser.id, transferAmount]);

        db.close();

        redirectWithFlash(res, '/dashboard', `Successfully transferred $${transferAmount.toFixed(2)} to ${recipient}.`);
    } catch (err) {
        db.close();
        console.error('Transfer error:', err);
        redirectWithFlash(res, '/dashboard', 'An error occurred during transfer.');
    }
});

// Initialize database and start server
initDb().then(() => {
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`Banking application running on http://localhost:${PORT}`);
    });
}).catch(err => {
    console.error('Failed to initialize database:', err);
    process.exit(1);
});

