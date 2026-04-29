const fs = require("fs");
const path = require("path");

const baseDir = path.join(__dirname, "backend/src");

// Arborescence des dossiers
const dirs = [
  "controllers",
  "routes",
  "services",
  "utils",
  "middlewares"
];

// Créer dossiers
dirs.forEach(dir => {
  const fullPath = path.join(baseDir, dir);
  fs.mkdirSync(fullPath, { recursive: true });
});

// Fichiers et leur contenu
const files = {
  "server.ts": `
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import authRoutes from "./routes/authRoutes";
import userRoutes from "./routes/userRoutes";
import otpRoutes from "./routes/otpRoutes";
import statsRoutes from "./routes/statsRoutes";

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/otp", otpRoutes);
app.use("/api/stats", statsRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(\`Server running on port \${PORT}\`));
`,

  ".env": `
PORT=5000
JWT_SECRET=ton_secret_jwt
SUPABASE_URL=https://votre-instance.supabase.co
SUPABASE_KEY=cle_secrete_supabase
`,

  "controllers/authController.ts": `
import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import { supabase } from "../services/supabaseClient";
import { generateToken } from "../utils/jwtHelper";

export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body;
  const { data, error } = await supabase
    .from("users")
    .select("*")
    .eq("email", email)
    .single();

  if (error || !data) return res.status(401).json({ message: "Invalid credentials" });

  const valid = await bcrypt.compare(password, data.password);
  if (!valid) return res.status(401).json({ message: "Invalid credentials" });

  const token = generateToken({ id: data.id, role: data.role });
  res.json({ token, user: data });
};
`,

  "controllers/userController.ts": `
import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import { supabase } from "../services/supabaseClient";

export const getUsers = async (req: Request, res: Response) => {
  const { data, error } = await supabase.from("users").select("*");
  if (error) return res.status(400).json({ error });
  res.json(data);
};

export const createUser = async (req: Request, res: Response) => {
  const { name, email, password, role } = req.body;
  const hashed = await bcrypt.hash(password, 10);
  const { data, error } = await supabase
    .from("users")
    .insert([{ name, email, password: hashed, role }])
    .select()
    .single();
  if (error) return res.status(400).json({ error });
  res.json(data);
};

export const updateUser = async (req: Request, res: Response) => {
  const { id } = req.params;
  const updates = req.body;
  if (updates.password) updates.password = await bcrypt.hash(updates.password, 10);
  const { data, error } = await supabase.from("users").update(updates).eq("id", id).select().single();
  if (error) return res.status(400).json({ error });
  res.json(data);
};

export const deleteUser = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { error } = await supabase.from("users").delete().eq("id", id);
  if (error) return res.status(400).json({ error });
  res.json({ message: "User deleted" });
};
`,

  "controllers/otpController.ts": `
import { Request, Response } from "express";
import { supabase } from "../services/supabaseClient";
import { generateOtp } from "../utils/otpGenerator";

export const generateOtpController = async (req: Request, res: Response) => {
  const { user_id } = req.body;
  const code = generateOtp();
  const expires_at = new Date(Date.now() + 5 * 60 * 1000); // 5 min

  await supabase.from("otp_logs").insert([{ user_id, otp_code: code, expires_at, verified: false }]);
  console.log(\`OTP for user \${user_id}: \${code}\`); // Pour dev
  res.json({ message: "OTP generated" });
};

export const verifyOtpController = async (req: Request, res: Response) => {
  const { user_id, otp_code } = req.body;
  const { data, error } = await supabase
    .from("otp_logs")
    .select("*")
    .eq("user_id", user_id)
    .eq("otp_code", otp_code)
    .single();

  if (error || !data) return res.status(400).json({ message: "Invalid OTP" });
  if (new Date(data.expires_at) < new Date()) return res.status(400).json({ message: "OTP expired" });

  await supabase.from("otp_logs").update({ verified: true }).eq("id", data.id);
  res.json({ message: "OTP verified" });
};
`,

  "controllers/statsController.ts": `
import { Request, Response } from "express";
import { supabase } from "../services/supabaseClient";

export const userStats = async (req: Request, res: Response) => {
  const { data, error } = await supabase.from("users").select("id, role, kycLevel, created_at");
  if (error) return res.status(400).json({ error });
  res.json(data);
};

export const kycStats = async (req: Request, res: Response) => {
  const { data, error } = await supabase.from("users").select("kycLevel, count(*)").group("kycLevel");
  if (error) return res.status(400).json({ error });
  res.json(data);
};

export const loginHistory = async (req: Request, res: Response) => {
  const { data, error } = await supabase.from("login_history").select("*");
  if (error) return res.status(400).json({ error });
  res.json(data);
};
`,

  "utils/jwtHelper.ts": `
import jwt from "jsonwebtoken";
const JWT_SECRET = process.env.JWT_SECRET || "secret";

export const generateToken = (payload: object, expiresIn = "1h") => {
  return jwt.sign(payload, JWT_SECRET, { expiresIn });
};

export const verifyToken = (token: string) => {
  return jwt.verify(token, JWT_SECRET);
};
`,

  "utils/otpGenerator.ts": `
export const generateOtp = (): string => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};
`,

  "middlewares/authMiddleware.ts": `
import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "secret";

export interface AuthRequest extends Request {
  user?: any;
}

export const authMiddleware = (roles: string[] = []) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    const token = authHeader.split(" ")[1];
    try {
      const decoded: any = jwt.verify(token, JWT_SECRET);
      if (roles.length && !roles.includes(decoded.role)) {
        return res.status(403).json({ message: "Forbidden" });
      }
      req.user = decoded;
      next();
    } catch (err) {
      return res.status(401).json({ message: "Invalid token" });
    }
  };
};
`,

  "services/supabaseClient.ts": `
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_KEY!;

export const supabase = createClient(supabaseUrl, supabaseKey);
`,

  "routes/authRoutes.ts": `
import { Router } from "express";
import { login } from "../controllers/authController";
import { generateOtpController, verifyOtpController } from "../controllers/otpController";

const router = Router();
router.post("/login", login);
router.post("/otp", generateOtpController);
router.post("/otp/verify", verifyOtpController);

export default router;
`,

  "routes/userRoutes.ts": `
import { Router } from "express";
import { getUsers, createUser, updateUser, deleteUser } from "../controllers/userController";
import { authMiddleware } from "../middlewares/authMiddleware";

const router = Router();
router.get("/", authMiddleware(["admin"]), getUsers);
router.post("/", authMiddleware(["admin"]), createUser);
router.put("/:id", authMiddleware(["admin"]), updateUser);
router.delete("/:id", authMiddleware(["admin"]), deleteUser);

export default router;
`,

  "routes/statsRoutes.ts": `
import { Router } from "express";
import { userStats, kycStats, loginHistory } from "../controllers/statsController";
import { authMiddleware } from "../middlewares/authMiddleware";

const router = Router();
router.get("/users", authMiddleware(["admin"]), userStats);
router.get("/kyc", authMiddleware(["admin"]), kycStats);
router.get("/logins", authMiddleware(["admin"]), loginHistory);

export default router;
`
};

// Créer fichiers avec contenu
for (const [filePath, content] of Object.entries(files)) {
  let fullPath = path.join(baseDir, filePath);
  let dir = path.dirname(fullPath);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(fullPath, content.trim());
  console.log(`✅ Fichier créé : ${fullPath}`);
}

console.log("🎉 Backend complet généré !");
