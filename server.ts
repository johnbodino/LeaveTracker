import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { format } from "date-fns";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("leave_tracker.db");
const JWT_SECRET = process.env.JWT_SECRET || "leave-tracker-secret-key";

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE,
    password TEXT,
    nickname TEXT,
    role TEXT CHECK(role IN ('admin', 'analyst')),
    vl_credits REAL DEFAULT 0,
    sl_credits REAL DEFAULT 0,
    last_credit_update TEXT
  );

  CREATE TABLE IF NOT EXISTS leave_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    type TEXT CHECK(type IN ('VL', 'SL')),
    start_date TEXT,
    end_date TEXT,
    days REAL,
    reason TEXT,
    status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );
`);

// Migration: Add nickname column if it doesn't exist (for existing databases)
try {
  const tableInfo: any = db.prepare("PRAGMA table_info(users)").all();
  const hasNickname = tableInfo.some((col: any) => col.name === 'nickname');
  if (!hasNickname) {
    db.exec("ALTER TABLE users ADD COLUMN nickname TEXT");
    console.log("Migration: Added nickname column to users table");
  }
} catch (err) {
  console.error("Migration error:", err);
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Helper to calculate credits
  const updateCredits = (user: any) => {
    const now = new Date();
    // Default to January 1st of the current year if no update has been recorded
    const lastUpdate = user.last_credit_update ? new Date(user.last_credit_update) : new Date(now.getFullYear(), 0, 1);
    
    // Calculate difference in months based on year and month only
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const lastYear = lastUpdate.getFullYear();
    const lastMonth = lastUpdate.getMonth();
    
    let monthsDiff = (currentYear - lastYear) * 12 + (currentMonth - lastMonth);
    
    if (monthsDiff > 0) {
      const newVL = user.vl_credits + (monthsDiff * 1.25);
      const newSL = user.sl_credits + (monthsDiff * 0.58);
      
      console.log(`Updating credits for ${user.email}: Diff=${monthsDiff}, OldVL=${user.vl_credits}, NewVL=${newVL}`);
      
      const updateStmt = db.prepare("UPDATE users SET vl_credits = ?, sl_credits = ?, last_credit_update = ? WHERE id = ?");
      updateStmt.run(newVL, newSL, now.toISOString(), user.id);
      return { ...user, vl_credits: newVL, sl_credits: newSL, last_credit_update: now.toISOString() };
    }
    return user;
  };

  // Auth Routes
  app.post("/api/signup", async (req, res) => {
    const { email, password, nickname } = req.body;
    try {
      const hashedPassword = await bcrypt.hash(password, 10);
      const now = new Date();
      // Initialize last_credit_update to the start of the current year
      const startOfYear = new Date(now.getFullYear(), 0, 1).toISOString();
      // Hardcode admin role for specific email
      const role = email === "ndsschedulingmanila@gmail.com" ? "admin" : "analyst";
      const stmt = db.prepare("INSERT INTO users (email, password, nickname, role, vl_credits, sl_credits, last_credit_update) VALUES (?, ?, ?, ?, ?, ?, ?)");
      const result = stmt.run(email, hashedPassword, nickname, role, 0, 0, startOfYear);
      res.json({ success: true, id: result.lastInsertRowid });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/login", async (req, res) => {
    const { email, password } = req.body;
    const user: any = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    
    if (user && await bcrypt.compare(password, user.password)) {
      const updatedUser = updateCredits(user);
      const token = jwt.sign({ id: updatedUser.id, email: updatedUser.email, role: updatedUser.role }, JWT_SECRET);
      res.json({ token, user: { id: updatedUser.id, email: updatedUser.email, nickname: updatedUser.nickname, role: updatedUser.role, vl_credits: updatedUser.vl_credits, sl_credits: updatedUser.sl_credits } });
    } else {
      res.status(401).json({ error: "Invalid credentials" });
    }
  });

  app.post("/api/auth/reset-password", async (req, res) => {
    const { email, tempPassword, newPassword } = req.body;
    const user: any = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    
    if (user && await bcrypt.compare(tempPassword, user.password)) {
      const hashedPassword = await bcrypt.hash(newPassword, 10);
      db.prepare("UPDATE users SET password = ? WHERE id = ?").run(hashedPassword, user.id);
      res.json({ success: true });
    } else {
      res.status(401).json({ error: "Invalid temporary password" });
    }
  });

  // Protected Middleware
  const authenticate = (req: any, res: any, next: any) => {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ error: "Unauthorized" });
    try {
      req.user = jwt.verify(token, JWT_SECRET);
      next();
    } catch {
      res.status(401).json({ error: "Invalid token" });
    }
  };

  // Leave Routes
  app.get("/api/me", authenticate, (req: any, res) => {
    const user: any = db.prepare("SELECT id, email, nickname, role, vl_credits, sl_credits FROM users WHERE id = ?").get(req.user.id);
    const updatedUser = updateCredits(user);
    res.json(updatedUser);
  });

  app.post("/api/leave", authenticate, (req: any, res) => {
    const { type, start_date, end_date, days, reason } = req.body;
    const stmt = db.prepare("INSERT INTO leave_requests (user_id, type, start_date, end_date, days, reason) VALUES (?, ?, ?, ?, ?, ?)");
    stmt.run(req.user.id, type, start_date, end_date, days, reason);
    res.json({ success: true });
  });

  app.get("/api/leave/my", authenticate, (req: any, res) => {
    const requests = db.prepare("SELECT * FROM leave_requests WHERE user_id = ? ORDER BY created_at DESC").all(req.user.id);
    res.json(requests);
  });

  // Admin Routes
  app.get("/api/admin/users", authenticate, (req: any, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: "Forbidden" });
    // Exclude the admin themselves from the employee list
    const users = db.prepare("SELECT id, email, nickname, role, vl_credits, sl_credits, last_credit_update FROM users WHERE role != 'admin'").all();
    res.json(users);
  });

  app.post("/api/admin/update-user", authenticate, (req: any, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: "Forbidden" });
    const { id, email, nickname } = req.body;
    try {
      db.prepare("UPDATE users SET email = ?, nickname = ? WHERE id = ?").run(email, nickname, id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/admin/delete-user", authenticate, (req: any, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: "Forbidden" });
    const { id } = req.body;
    try {
      db.transaction(() => {
        db.prepare("DELETE FROM leave_requests WHERE user_id = ?").run(id);
        db.prepare("DELETE FROM users WHERE id = ?").run(id);
      })();
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/admin/reset-password", authenticate, async (req: any, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: "Forbidden" });
    const { id } = req.body;
    try {
      const tempPassword = Math.random().toString(36).slice(-8);
      const hashedPassword = await bcrypt.hash(tempPassword, 10);
      db.prepare("UPDATE users SET password = ? WHERE id = ?").run(hashedPassword, id);
      res.json({ success: true, tempPassword });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/admin/update-credits", authenticate, (req: any, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: "Forbidden" });
    const { id, vl_credits, sl_credits } = req.body;
    try {
      db.prepare("UPDATE users SET vl_credits = ?, sl_credits = ? WHERE id = ?").run(vl_credits, sl_credits, id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.get("/api/admin/requests", authenticate, (req: any, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: "Forbidden" });
    const requests = db.prepare(`
      SELECT lr.*, u.email as user_email 
      FROM leave_requests lr 
      JOIN users u ON lr.user_id = u.id 
      ORDER BY lr.created_at DESC
    `).all();
    res.json(requests);
  });

  app.post("/api/admin/delete-request", authenticate, (req: any, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: "Forbidden" });
    const { id } = req.body;
    
    try {
      db.transaction(() => {
        const request: any = db.prepare("SELECT * FROM leave_requests WHERE id = ?").get(id);
        if (!request) throw new Error("Request not found");
        
        // Refund credits if it was already approved
        if (request.status === 'approved') {
          const creditKey = request.type === 'VL' ? 'vl_credits' : 'sl_credits';
          db.prepare(`UPDATE users SET ${creditKey} = ${creditKey} + ? WHERE id = ?`).run(request.days, request.user_id);
        }
        
        db.prepare("DELETE FROM leave_requests WHERE id = ?").run(id);
      })();
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/admin/reset-request", authenticate, (req: any, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: "Forbidden" });
    const { id } = req.body;
    
    try {
      db.transaction(() => {
        const request: any = db.prepare("SELECT * FROM leave_requests WHERE id = ?").get(id);
        if (!request) throw new Error("Request not found");
        
        // Refund credits if it was approved before resetting to pending
        if (request.status === 'approved') {
          const creditKey = request.type === 'VL' ? 'vl_credits' : 'sl_credits';
          db.prepare(`UPDATE users SET ${creditKey} = ${creditKey} + ? WHERE id = ?`).run(request.days, request.user_id);
        }
        
        db.prepare("UPDATE leave_requests SET status = 'pending' WHERE id = ?").run(id);
      })();
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/admin/approve", authenticate, (req: any, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: "Forbidden" });
    const { id, status } = req.body;
    
    db.transaction(() => {
      const request: any = db.prepare("SELECT * FROM leave_requests WHERE id = ?").get(id);
      if (!request) throw new Error("Request not found");
      
      if (status === 'approved') {
        const user: any = db.prepare("SELECT * FROM users WHERE id = ?").get(request.user_id);
        const creditKey = request.type === 'VL' ? 'vl_credits' : 'sl_credits';
        
        if (user[creditKey] < request.days) {
          throw new Error("Insufficient credits");
        }
        
        db.prepare(`UPDATE users SET ${creditKey} = ${creditKey} - ? WHERE id = ?`).run(request.days, request.user_id);
      }
      
      db.prepare("UPDATE leave_requests SET status = ? WHERE id = ?").run(status, id);
    })();
    
    res.json({ success: true });
  });

  app.get("/api/admin/download-db", authenticate, (req: any, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: "Forbidden" });
    const dbPath = path.join(__dirname, "leave_tracker.db");
    res.download(dbPath, `leave_tracker_backup_${format(new Date(), 'yyyy-MM-dd')}.db`);
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
