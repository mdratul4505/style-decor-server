const express = require("express");
const cors = require("cors");
require("dotenv").config();
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
const admin = require("firebase-admin");
const { sendSMS } = require("./utils/smsSender");

const app = express();
const port = process.env.PORT || 4000;

// Environment Validation
const requiredEnv = ["URI", "STRIPE_SECRET_KEY", "FB_SERVICE_KEY"];
const missingEnv = requiredEnv.filter((key) => !process.env[key]);
if (missingEnv.length > 0) {
  console.error(`ERROR: Missing required environment variables: ${missingEnv.join(", ")}`);
  process.exit(1);
}
// Firebase Admin setup
// const decoded = Buffer.from(process.env.FB_SERVICE_KEY, "base64").toString(
//   "utf-8"
// );
// const serviceAccount = JSON.parse(decoded);

// admin.initializeApp({
//   credential: admin.credential.cert(serviceAccount),
// });

// Middleware
app.use(express.json());
app.use(
  cors({
    origin: [process.env.DOMAIN_URL, "http://localhost:5173"],
    credentials: true,
  })
);

// JWT Middleware
// const   = async (req, res, next) => {
//   const token = req?.headers?.authorization?.split(" ")[1];
//   if (!token) return res.status(401).send({ message: "Unauthorized Access!" });

//   try {
//     const decoded = await admin.auth().verifyIdToken(token);
//     req.tokenEmail = decoded.email;
//     next();
//   } catch (err) {
//     console.error("Firebase verify error:", err);
//     return res.status(401).send({ message: "Unauthorized Access!", err });
//   }
// };

// MongoDB connection
const client = new MongoClient(process.env.URI, {
  serverApi: { version: ServerApiVersion.v1 },
});

async function run() {
  try {
    await client.connect();
    const db = client.db("LuxePlan");
    const usersCollection = db.collection("users");
    const serviceCollection = db.collection("service");
    const bookingsCollection = db.collection("bookings");
    const paymentCollection = db.collection("payments");
    const decoratorCollection = db.collection("decorator");

    console.log("Connected to MongoDB!");
