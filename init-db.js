const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const path = require('path');

const DATABASE = 'bank.db';

// Users to create - each will start with $2000
const users = [
    ['alice', 'password123'],
    ['bob', 'password123'],
    ['charlie', 'password123']
];

function initDb() {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DATABASE, (err) => {
            if (err) {
                console.error('Error opening database:', err);
                reject(err);
                return;
            }
        });

        db.serialize(() => {
            // Create tables if they don't exist
            db.run(`CREATE TABLE IF NOT EXISTS users
                    (id INTEGER PRIMARY KEY AUTOINCREMENT,
                     username TEXT UNIQUE NOT NULL,
                     password TEXT NOT NULL,
                     balance REAL DEFAULT 2000.00)`, (err) => {
                if (err) {
                    console.error('Error creating users table:', err);
                    reject(err);
                    return;
                }
            });

            db.run(`CREATE TABLE IF NOT EXISTS transactions
                    (id INTEGER PRIMARY KEY AUTOINCREMENT,
                     from_user_id INTEGER,
                     to_user_id INTEGER,
                     amount REAL NOT NULL,
                     timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                     FOREIGN KEY (from_user_id) REFERENCES users (id),
                     FOREIGN KEY (to_user_id) REFERENCES users (id))`, (err) => {
                if (err) {
                    console.error('Error creating transactions table:', err);
                    reject(err);
                    return;
                }
            });

            // Clear existing users (optional - comment out if you want to keep existing users)
            db.run('DELETE FROM users', async (err) => {
                if (err) {
                    console.error('Error clearing users:', err);
                    reject(err);
                    return;
                }

                // Insert users with $2000 balance
                const stmt = db.prepare('INSERT INTO users (username, password, balance) VALUES (?, ?, ?)');
                
                try {
                    for (const [username, password] of users) {
                        const hash = await bcrypt.hash(password, 10);
                        await new Promise((resolve, reject) => {
                            stmt.run([username, hash, 2000.00], (err) => {
                                if (err) {
                                    console.error(`Error inserting user ${username}:`, err);
                                    reject(err);
                                } else {
                                    console.log(`✓ Created user: ${username} with balance $2000.00`);
                                    resolve();
                                }
                            });
                        });
                    }
                    
                    stmt.finalize((err) => {
                        if (err) {
                            console.error('Error finalizing statement:', err);
                            reject(err);
                        } else {
                            console.log('\nDatabase initialized successfully!');
                            db.close((err) => {
                                if (err) {
                                    console.error('Error closing database:', err);
                                    reject(err);
                                } else {
                                    resolve();
                                }
                            });
                        }
                    });
                } catch (err) {
                    stmt.finalize();
                    reject(err);
                }
            });
        });
    });
}

// Run the initialization
initDb()
    .then(() => {
        console.log('All done!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Failed to initialize database:', err);
        process.exit(1);
    });

