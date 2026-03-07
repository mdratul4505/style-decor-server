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

        // Role Middleware //
    // const    = async (req, res, next) => {
    //   const email = req.tokenEmail;
    //   if (!email)
    //     return res.status(401).send({ message: "Unauthorized Access!" });

    //   const user = await usersCollection.findOne({ email });

    //   if (user.role !== "admin") {
    //     return res
    //       .status(403)
    //       .send({ message: "Admin only actions", role: user?.role });
    //   }

    //   next();
    // };
    // const     = async (req, res, next) => {
    //   const email = req.tokenEmail;
    //   if (!email)
    //     return res.status(401).send({ message: "Unauthorized Access!" });

    //   const user = await usersCollection.findOne({ email });

    //   if (user.role !== "decorator") {
    //     return res
    //       .status(403)
    //       .send({ message: "Decorators only actions", role: user?.role });
    //   }

    //   next();
    // };

    // ====== USERS ======

    app.get("/users", async (req, res) => {
      const adminEmail = req.tokenEmail;

      const page = parseInt(req.query.page) || 1;
      const size = parseInt(req.query.size) || 9;
      const skip = (page - 1) * size;

      const query = { email: { $ne: adminEmail } };

      try {
        const count = await usersCollection.countDocuments(query);

        const users = await usersCollection
          .find(query)
          .skip(skip)
          .limit(size)
          .toArray();

        res.send({ users, count });
      } catch (error) {
        console.error("Error fetching users:", error);
        res.status(500).send({ message: "Failed to fetch users" });
      }
    });

        app.post("/users", async (req, res) => {
      const userData = req.body;
      const now = new Date().toISOString();
      userData.createdAt = now;
      userData.lastLogin = now;
      userData.role = "client";

      const query = { email: userData.email };
      const alreadyExist = await usersCollection.findOne(query);

      if (alreadyExist) {
        const result = await usersCollection.updateOne(query, {
          $set: { lastLogin: now },
        });
        return res.send(result);
      }

      const result = await usersCollection.insertOne(userData);
      res.send(result);
    });

    app.patch("/users/:id", async (req, res) => {
      const id = req.params.id;
      const { role } = req.body;

      const filter = { _id: new ObjectId(id) };
      const update = { $set: { role: role } };

      const result = await usersCollection.updateOne(filter, update);
      res.send(result);
    });

    app.get("/user/role", async (req, res) => {
      const user = await usersCollection.findOne({ email: req.tokenEmail });
      res.send({ role: user?.role || "client" });
    });

        // ====== SERVICES ======

    app.get("/services", async (req, res) => {
      console.log("[GET /services] Hits");
      const { search, category, minBudget, maxBudget, sort } = req.query;

      const page = parseInt(req.query.page) || 1;
      const size = parseInt(req.query.size) || 9;
      const skip = (page - 1) * size;

      const query = {};

      if (search) {
        query.service_name = { $regex: search, $options: "i" };
      }

      if (category && category !== "all") {
        query.service_category = category;
      }

      if (minBudget || maxBudget) {
        query.cost = {};
        if (minBudget) query.cost.$gte = parseFloat(minBudget);
        if (maxBudget) query.cost.$lte = parseFloat(maxBudget);
      }

      let sortOptions = {};
      if (sort === "price_asc") sortOptions = { cost: 1 };
      else if (sort === "price_desc") sortOptions = { cost: -1 };
      else if (sort === "rating_desc") sortOptions = { ratings: -1 };
      else sortOptions = { _id: -1 }; // Default: Newest

      try {
        const count = await serviceCollection.countDocuments(query);

        const services = await serviceCollection
          .find(query)
          .sort(sortOptions)
          .skip(skip)
          .limit(size)
          .toArray();

        res.send({ services, count });
      } catch (error) {
        console.error("Error fetching services:", error);
        res.status(500).send({ message: "Failed to fetch services" });
      }
    });

    app.get("/services/top-rated", async (req, res) => {
      const topServices = await serviceCollection
        .find()
        .sort({ ratings: -1 })
        .limit(4)
        .toArray();

      res.send(topServices);
    });

    app.get("/service/:id", async (req, res) => {
      const { id } = req.params;
      const service = await serviceCollection.findOne({
        _id: new ObjectId(id),
      });
      res.send(service);
    });

    app.post("/service", async (req, res) => {
      const result = await serviceCollection.insertOne(req.body);
      res.send(result);
    });

    app.put("/service/:id", async (req, res) => {
      const { id } = req.params;
      const updatedData = req.body;
      const result = await serviceCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: updatedData }
      );
      res.send(result);
    });

    app.delete("/service/:id", async (req, res) => {
      const { id } = req.params;
      const result = await serviceCollection.deleteOne({
        _id: new ObjectId(id),
      });
      res.send(result);
    });

    // BOOKINGS
    app.get("/bookings", async (req, res) => {
      const { serviceId, date, email } = req.query;
      const page = parseInt(req.query.page) || 1;
      const size = parseInt(req.query.size) || 9;
      const skip = (page - 1) * size;

      const query = {};
      if (serviceId) query.serviceId = serviceId;
      if (date) query.date = date;
      if (email) query.userEmail = email;

      try {
        const count = await bookingsCollection.countDocuments(query);

        const bookings = await bookingsCollection
          .find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(size)
          .toArray();

        res.send({ bookings, count });
      } catch (error) {
        console.error("Error fetching bookings:", error);
        res.status(500).send({ message: "Failed to fetch bookings" });
      }
    });

    app.post("/bookings", async (req, res) => {
      const booking = req.body;
      booking.status = "pending";
      booking.paymentStatus = "unpaid";
      booking.createdAt = new Date();

      const result = await bookingsCollection.insertOne(booking);
