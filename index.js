const express = require("express");
const cors = require("cors");
require("dotenv").config();
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
const admin = require("firebase-admin");

const app = express();
const port = process.env.PORT || 4000;

// Firebase Admin setup
try {
  const decoded = Buffer.from(process.env.FB_SERVICE_KEY, "base64").toString("utf-8");
  const serviceAccount = JSON.parse(decoded);
  if (serviceAccount.private_key) {
    serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, "\n");
  }
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
  console.log("Firebase Admin Initialized");
} catch (error) {
  console.error("Firebase Admin Initialization Error:", error.message);
}

// Middleware
app.use(express.json());
app.use(
  cors({
    origin: [process.env.DOMAIN_URL, "http://localhost:5173", "http://localhost:5174"],
    credentials: true,
  })
);

// Token extractor middleware
app.use(async (req, res, next) => {
  const token = req?.headers?.authorization?.split(" ")[1];
  if (token) {
    try {
      const decoded = await admin.auth().verifyIdToken(token);
      req.tokenEmail = decoded.email;
    } catch (err) {
      // console.error("Token extraction failed:", err.message);
    }
  }
  next();
});

// MongoDB connection
const client = new MongoClient(process.env.URI, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
  connectTimeoutMS: 10000, // Wait 10s for connection
  serverSelectionTimeoutMS: 10000, // Wait 10s for server selection
});

let db, usersCollection, serviceCollection, bookingsCollection, paymentCollection, decoratorCollection, couponCollection;

async function run() {
  try {
    console.log("Attempting to connect to MongoDB...");
    await client.connect();

    // Test the connection
    await client.db("admin").command({ ping: 1 });

    db = client.db("DecorNest");
    usersCollection = db.collection("users");
    serviceCollection = db.collection("service");
    bookingsCollection = db.collection("bookings");
    paymentCollection = db.collection("payments");
    decoratorCollection = db.collection("decorator");
    couponCollection = db.collection("coupons");

    console.log("Successfully connected to MongoDB Atlas!");
  } catch (err) {
    console.error("MongoDB Connection Failed! Error Detail:");
    console.error("Code:", err.code);
    console.error("Message:", err.message);
    console.log("Tip: Check if your IP is whitelisted in MongoDB Atlas and if your internet is working.");
    console.log("Server will still run, but DB features (login/save/fetch) will be unavailable.");
  }
}
run();

// DB Check Middleware
const checkDB = (req, res, next) => {
  if (!usersCollection) {
    return res.status(503).send({ message: "Database not ready. Please check connection." });
  }
  next();
};

// ====== USERS ======
app.get("/users", checkDB, async (req, res) => {
  const adminEmail = req.tokenEmail;
  const page = parseInt(req.query.page) || 1;
  const size = parseInt(req.query.size) || 9;
  const skip = (page - 1) * size;
  const query = { email: { $ne: adminEmail } };

  try {
    const count = await usersCollection.countDocuments(query);
    const users = await usersCollection.find(query).skip(skip).limit(size).toArray();
    res.send({ users, count });
  } catch (error) {
    res.status(500).send({ message: "Failed to fetch users" });
  }
});

app.post("/users", checkDB, async (req, res) => {
  try {
    const userData = req.body;
    const now = new Date().toISOString();
    userData.createdAt = now;
    userData.lastLogin = now;
    userData.role = "client";

    const query = { email: userData.email };
    const alreadyExist = await usersCollection.findOne(query);

    if (alreadyExist) {
      const result = await usersCollection.updateOne(query, { $set: { lastLogin: now } });
      return res.send(result);
    }

    const result = await usersCollection.insertOne(userData);
    res.send(result);
  } catch (error) {
    console.error("Error in POST /users:", error);
    res.status(500).send({ message: "Failed to create or update user", error: error.message });
  }
});

app.patch("/users/:id", checkDB, async (req, res) => {
  const id = req.params.id;
  const { role } = req.body;
  const filter = { _id: new ObjectId(id) };
  const update = { $set: { role: role } };
  const result = await usersCollection.updateOne(filter, update);
  res.send(result);
});

app.get("/user/role", checkDB, async (req, res) => {
  const user = await usersCollection.findOne({ email: req.tokenEmail });
  res.send({ role: user?.role || "client" });
});

// ====== SERVICES ======
app.get("/services", checkDB, async (req, res) => {
  const { search, category, minBudget, maxBudget, sort } = req.query;
  const page = parseInt(req.query.page) || 1;
  const size = parseInt(req.query.size) || 9;
  const skip = (page - 1) * size;

  const query = {};
  if (search) query.service_name = { $regex: search, $options: "i" };
  if (category && category !== "all") query.service_category = category;
  if (minBudget || maxBudget) {
    query.cost = {};
    if (minBudget) query.cost.$gte = parseFloat(minBudget);
    if (maxBudget) query.cost.$lte = parseFloat(maxBudget);
  }

  let sortOptions = {};
  if (sort === "price_asc") sortOptions = { cost: 1 };
  else if (sort === "price_desc") sortOptions = { cost: -1 };
  else if (sort === "rating_desc") sortOptions = { ratings: -1 };
  else sortOptions = { _id: -1 };

  try {
    const count = await serviceCollection.countDocuments(query);
    const services = await serviceCollection.find(query).sort(sortOptions).skip(skip).limit(size).toArray();
    res.send({ services, count });
  } catch (error) {
    res.status(500).send({ message: "Failed to fetch services" });
  }
});

app.get("/services/top-rated", checkDB, async (req, res) => {
  const topServices = await serviceCollection.find().sort({ ratings: -1 }).limit(4).toArray();
  res.send(topServices);
});

app.get("/service/:id", checkDB, async (req, res) => {
  const service = await serviceCollection.findOne({ _id: new ObjectId(req.params.id) });
  res.send(service);
});

app.post("/service", checkDB, async (req, res) => {
  const result = await serviceCollection.insertOne(req.body);
  res.send(result);
});

app.put("/service/:id", checkDB, async (req, res) => {
  const result = await serviceCollection.updateOne({ _id: new ObjectId(req.params.id) }, { $set: req.body });
  res.send(result);
});

app.delete("/service/:id", checkDB, async (req, res) => {
  const result = await serviceCollection.deleteOne({ _id: new ObjectId(req.params.id) });
  res.send(result);
});

// ====== BOOKINGS ======
app.get("/bookings", checkDB, async (req, res) => {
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
    const bookings = await bookingsCollection.find(query).sort({ createdAt: -1 }).skip(skip).limit(size).toArray();
    res.send({ bookings, count });
  } catch (error) {
    res.status(500).send({ message: "Failed to fetch bookings" });
  }
});

app.post("/bookings", checkDB, async (req, res) => {
  const booking = req.body;
  booking.status = "pending";
  booking.paymentStatus = "unpaid";
  booking.createdAt = new Date();
  const result = await bookingsCollection.insertOne(booking);
  res.send(result);
});

app.get("/bookings/assigned", checkDB, async (req, res) => {
  const { decoratorEmail, page, size } = req.query;
  const pageNumber = parseInt(page) || 1;
  const pageSize = parseInt(size) || 9;
  const skip = (pageNumber - 1) * pageSize;

  let query = { status: { $nin: ["completed"] } };
  if (decoratorEmail) {
    query.$or = [{ decoratorEmail: decoratorEmail }, { decoratorEmails: { $in: [decoratorEmail] } }];
  }

  try {
    const totalCount = await bookingsCollection.countDocuments(query);
    const bookings = await bookingsCollection.find(query).sort({ date: 1 }).skip(skip).limit(pageSize).toArray();
    res.send({ projects: bookings, count: totalCount });
  } catch (error) {
    res.status(500).send({ message: "Failed to fetch assigned projects." });
  }
});

app.get("/bookings/today", checkDB, async (req, res) => {
  const { decoratorEmail, page, size } = req.query;
  const pageNumber = parseInt(page) || 1;
  const pageSize = parseInt(size) || 9;
  const skip = (pageNumber - 1) * pageSize;

  // Get current date in YYYY-MM-DD format (matches frontend booking format)
  const today = new Date().toLocaleDateString("en-CA"); // en-CA gives YYYY-MM-DD

  let query = { 
    date: today,
    status: { $ne: "completed" } 
  };

  if (decoratorEmail) {
    query.$or = [
      { decoratorEmail: decoratorEmail },
      { decoratorEmails: { $in: [decoratorEmail] } }
    ];
  }

  try {
    const totalCount = await bookingsCollection.countDocuments(query);
    const bookings = await bookingsCollection.find(query).sort({ time: 1 }).skip(skip).limit(pageSize).toArray();
    res.send({ projects: bookings, count: totalCount });
  } catch (error) {
    res.status(500).send({ message: "Failed to fetch today's schedule." });
  }
});

app.patch("/bookings/:id/assign", checkDB, async (req, res) => {
  const { id } = req.params;
  const { decoratorEmails, decoratorIds, decoratorNames } = req.body;
  const query = { _id: new ObjectId(id) };

  const updateDoc = {
    $set: {
      status: "assigned",
      decoratorEmails,
      decoratorIds,
      decoratorNames,
      // Fallback for parts of the app expecting single values
      decoratorName: decoratorNames[0],
      decoratorId: decoratorIds[0],
      decoratorEmail: decoratorEmails[0],
    },
  };

  try {
    const result = await bookingsCollection.updateOne(query, updateDoc);
    // Update decorator status
    if (decoratorIds && decoratorIds.length > 0) {
      await decoratorCollection.updateMany(
        { _id: { $in: decoratorIds.map((dId) => new ObjectId(dId)) } },
        { $set: { workStatus: "assigned" } }
      );
    }
    res.send(result);
  } catch (error) {
    console.error("Assignment Error:", error);
    res.status(500).send({ message: "Failed to assign decorators" });
  }
});

app.patch("/bookings/:id/assigned", checkDB, async (req, res) => {
  const { id } = req.params;
  const { status, decoratorId } = req.body;
  const query = { _id: new ObjectId(id) };
  const updatedDoc = { $set: { status, decoratorId } };
  const result = await bookingsCollection.updateOne(query, updatedDoc);

  if (decoratorId) {
    const decoratorQuery = { _id: new ObjectId(decoratorId) };
    let decoratorUpdatedDoc = null;
    if (status === "planning") decoratorUpdatedDoc = { $set: { workStatus: "working" } };
    if (status === "completed") decoratorUpdatedDoc = { $set: { workStatus: "available" } };
    if (decoratorUpdatedDoc) await decoratorCollection.updateOne(decoratorQuery, decoratorUpdatedDoc);
  }
  res.send({ success: true, result });
});

// ====== PAYMENTS ======
app.get("/payments", checkDB, async (req, res) => {
  const { email, page, size } = req.query;
  const pageNumber = parseInt(page) || 1;
  const pageSize = parseInt(size) || 9;
  const skip = (pageNumber - 1) * pageSize;

  if (!email) {
    return res.status(400).send({ message: "Email is required" });
  }

  const query = { customer_email: email };

  try {
    const count = await paymentCollection.countDocuments(query);
    const payments = await paymentCollection
      .find(query)
      .sort({ paidAt: -1 })
      .skip(skip)
      .limit(pageSize)
      .toArray();
    res.send({ payments, count });
  } catch (error) {
    console.error("Error fetching payments:", error);
    res.status(500).send({ message: "Failed to fetch payments" });
  }
});

// ====== STRIPE ======
app.post("/create-checkout-session", async (req, res) => {
  try {
    const info = req.body;
    
    if (!info.cost || isNaN(info.cost)) {
      return res.status(400).send({ error: "Invalid cost provided" });
    }

    // Stripe expects amount in smallest currency unit (poisha for BDT)
    const amount = Math.round(parseFloat(info.cost) * 100);

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "bdt",
            product_data: {
              name: info.service_name || "Service Payment",
            },
            unit_amount: amount,
          },
          quantity: 1,
        },
      ],
      customer_email: info.userEmail,
      mode: "payment",
      metadata: {
        bookingId: String(info.bookingId),
        serviceId: String(info.serviceId),
        userEmail: String(info.userEmail),
      },
      success_url: `${process.env.DOMAIN_URL}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.DOMAIN_URL}/service/${info.serviceId}`,
    });
    res.send({ url: session.url });
  } catch (err) {
    console.error("Stripe Error:", err.message);
    res.status(500).send({ 
      error: "Failed to create payment session", 
      detail: err.message 
    });
  }
});

// ====== PAYMENT SUCCESS ======
app.patch("/payment-success", checkDB, async (req, res) => {
  try {
    const { sessionId } = req.body;
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const transactionId = session.payment_intent;
    const existingPayment = await paymentCollection.findOne({ transactionId });
    if (existingPayment) return res.send({ success: true, paymentInfo: existingPayment });

    if (session.payment_status === "paid") {
      const bookingId = session.metadata.bookingId;
      await bookingsCollection.updateOne({ _id: new ObjectId(bookingId) }, { $set: { paymentStatus: "paid" } });
      const payment = {
        amount: session.amount_total / 100,
        currency: session.currency,
        customer_email: session.customer_email,
        serviceId: session.metadata.serviceId,
        serviceName: session.metadata.service_name,
        transactionId,
        paymentStatus: session.payment_status,
        paidAt: new Date(),
      };
      const paymentResult = await paymentCollection.insertOne(payment);
      const insertedPayment = await paymentCollection.findOne({ _id: paymentResult.insertedId });
      return res.send({ success: true, paymentInfo: insertedPayment });
    }
    res.send({ success: false });
  } catch (err) {
    res.status(500).send({ success: false, error: err.message });
  }
});

// ====== COUPONS ======
app.post("/coupons", checkDB, async (req, res) => {
  try {
    const { code, discountType, amount, expiryDate } = req.body;
    const coupon = { code: code.toUpperCase(), discountType, amount: parseFloat(amount), expiryDate: new Date(expiryDate), isActive: true, createdAt: new Date() };
    const existing = await couponCollection.findOne({ code: coupon.code });
    if (existing) return res.status(400).send({ message: "Coupon code already exists!" });
    res.send(await couponCollection.insertOne(coupon));
  } catch (error) {
    res.status(500).send({ message: "Failed to create coupon" });
  }
});

app.get("/coupons", checkDB, async (req, res) => {
  res.send(await couponCollection.find().sort({ createdAt: -1 }).toArray());
});

app.post("/coupons/validate", checkDB, async (req, res) => {
  try {
    const { code, serviceCost } = req.body;
    const coupon = await couponCollection.findOne({ code: code.toUpperCase(), isActive: true });
    if (!coupon) return res.status(404).send({ message: "Invalid coupon code" });
    if (new Date() > new Date(coupon.expiryDate)) return res.status(400).send({ message: "Coupon has expired" });
    let discountAmount = coupon.discountType === "percent" ? (serviceCost * coupon.amount) / 100 : coupon.amount;
    res.send({ success: true, discountAmount: Math.min(discountAmount, serviceCost), code: coupon.code, type: coupon.discountType, value: coupon.amount });
  } catch (error) {
    res.status(500).send({ message: "Failed to validate coupon" });
  }
});

// ====== RECOMMENDATION ======
app.post("/decorators/recommend", checkDB, async (req, res) => {
  try {
    const { category } = req.body;
    const query = { workStatus: "available" };
    if (category) query.specialty = { $regex: category, $options: "i" };
    res.send(await decoratorCollection.find(query).sort({ rating: -1 }).limit(3).toArray());
  } catch (error) {
    res.status(500).send({ message: "Failed to get recommendations" });
  }
});

// ====== DASHBOARD ADMIN ======
app.get("/dashboard/admin/bookings-status", checkDB, async (req, res) => {
  const stats = await bookingsCollection.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }, { $project: { status: "$_id", count: 1, _id: 0 } }]).toArray();
  res.send(stats);
});

app.get("/dashboard/admin/revenue", checkDB, async (req, res) => {
  const revenue = await paymentCollection.aggregate([{ $match: { paymentStatus: "paid" } }, { $group: { _id: null, totalRevenue: { $sum: "$amount" } } }]).toArray();
  res.send(revenue[0] || { totalRevenue: 0 });
});

app.get("/dashboard/admin/services-demand", checkDB, async (req, res) => {
  res.send(await bookingsCollection.aggregate([{ $group: { _id: "$service_name", count: { $sum: 1 } } }, { $project: { service: "$_id", count: 1, _id: 0 } }]).toArray());
});

app.get("/dashboard/admin/monthly-stats", checkDB, async (req, res) => {
  try {
    const stats = await paymentCollection.aggregate([
      { $match: { paymentStatus: "paid" } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$paidAt" } },
          revenue: { $sum: "$amount" },
          bookings: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } },
      { $project: { name: "$_id", revenue: 1, bookings: 1, _id: 0 } }
    ]).toArray();
    res.send(stats);
  } catch (error) {
    res.status(500).send({ message: "Failed to fetch monthly stats" });
  }
});

app.get("/dashboard/admin/revenue-by-service", checkDB, async (req, res) => {
  try {
    const stats = await paymentCollection.aggregate([
      { $match: { paymentStatus: "paid" } },
      {
        $group: {
          _id: "$serviceName",
          totalRevenue: { $sum: "$amount" }
        }
      },
      { $sort: { totalRevenue: -1 } },
      { $project: { service: "$_id", totalRevenue: 1, _id: 0 } }
    ]).toArray();
    res.send(stats);
  } catch (error) {
    res.status(500).send({ message: "Failed to fetch revenue by service" });
  }
});

app.get("/dashboard/admin/activity-stats", checkDB, async (req, res) => {
  const { range } = req.query;
  let format = "%Y-%m-%d";
  if (range === "12w") format = "%Y-W%U";
  if (range === "12m") format = "%Y-%m";

  try {
    const timeline = await bookingsCollection.aggregate([
      {
        $group: {
          _id: { $dateToString: { format: format, date: "$createdAt" } },
          bookings: { $sum: 1 },
          assigned: { $sum: { $cond: [{ $ne: ["$status", "pending"] }, 1, 0] } },
          completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } }
        }
      },
      { $sort: { _id: 1 } }
    ]).toArray();

    const totals = {
      bookings: await bookingsCollection.countDocuments(),
      assigned: await bookingsCollection.countDocuments({ status: { $ne: "pending" } }),
      completed: await bookingsCollection.countDocuments({ status: "completed" })
    };

    res.send({ timeline, totals });
  } catch (error) {
    res.status(500).send({ message: "Failed to fetch activity stats" });
  }
});

// ====== DASHBOARD USER/DECORATOR ======
app.get("/dashboard/user/bookings", checkDB, async (req, res) => {
  res.send(await bookingsCollection.find({ userEmail: req.tokenEmail }).sort({ date: -1 }).toArray());
});

app.get("/dashboard/user/payments", checkDB, async (req, res) => {
  if (!req.tokenEmail) return res.send([]);
  res.send(await paymentCollection.find({ customer_email: req.tokenEmail }).sort({ paidAt: -1 }).toArray());
});

app.get("/dashboard/user/monthly-spending", checkDB, async (req, res) => {
  if (!req.tokenEmail) return res.send([]);
  try {
    const spending = await paymentCollection.aggregate([
      { $match: { customer_email: req.tokenEmail } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$paidAt" } },
          spending: { $sum: "$amount" }
        }
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          name: "$_id",
          spending: 1,
          _id: 0
        }
      }
    ]).toArray();
    res.send(spending);
  } catch (error) {
    res.status(500).send({ message: "Failed to fetch spending data" });
  }
});

app.get("/dashboard/decorator/projects", checkDB, async (req, res) => {
  if (!req.tokenEmail) return res.send([]);
  const query = {
    $or: [{ decoratorEmail: req.tokenEmail }, { decoratorEmails: { $in: [req.tokenEmail] } }]
  };
  res.send(await bookingsCollection.find(query).sort({ date: 1 }).toArray());
});

app.get("/dashboard/decorator/today", checkDB, async (req, res) => {
  if (!req.tokenEmail) return res.send([]);
  const today = new Date().toLocaleDateString("en-CA");
  const query = { 
    date: today,
    $or: [{ decoratorEmail: req.tokenEmail }, { decoratorEmails: { $in: [req.tokenEmail] } }]
  };
  res.send(await bookingsCollection.find(query).toArray());
});

app.get("/dashboard/decorator/earnings", checkDB, async (req, res) => {
  if (!req.tokenEmail) return res.send({ totalEarnings: 0 });
  const query = { 
    status: "completed",
    $or: [{ decoratorEmail: req.tokenEmail }, { decoratorEmails: { $in: [req.tokenEmail] } }]
  };
  try {
    const projects = await bookingsCollection.find(query).toArray();
    const totalEarnings = projects.reduce((sum, p) => sum + (Number(p.cost) || 0), 0);
    res.send({ totalEarnings });
  } catch (error) {
    res.status(500).send({ totalEarnings: 0 });
  }
});

app.get("/dashboard/decorator/monthly-earnings", checkDB, async (req, res) => {
  if (!req.tokenEmail) return res.send([]);
  try {
    const stats = await bookingsCollection.aggregate([
      { 
        $match: { 
          status: "completed",
          $or: [{ decoratorEmail: req.tokenEmail }, { decoratorEmails: { $in: [req.tokenEmail] } }]
        } 
      },
      {
        $group: {
          _id: { $substr: ["$date", 0, 7] }, // Groups by YYYY-MM
          earnings: { $sum: "$cost" }
        }
      },
      { $sort: { _id: 1 } },
      { $project: { name: "$_id", earnings: 1, _id: 0 } }
    ]).toArray();
    res.send(stats);
  } catch (error) {
    res.status(500).send({ message: "Failed to fetch earnings history" });
  }
});

app.post("/decorator", checkDB, async (req, res) => {
  try {
    const application = req.body;
    const query = { email: application.email };
    
    // Check if already applied
    const existing = await decoratorCollection.findOne(query);
    if (existing) {
      return res.status(409).send({ message: "Application already submitted!" });
    }

    const result = await decoratorCollection.insertOne({
      ...application,
      status: "pending",      // Status for admin approval
      workStatus: "available", // Default work status
      ratings: 5,             // Initial rating
    });
    res.send(result);
  } catch (error) {
    res.status(500).send({ message: "Failed to submit application" });
  }
});

app.patch("/decorators/:id", checkDB, async (req, res) => {
  const id = req.params.id;
  const { status } = req.body;
  const filter = { _id: new ObjectId(id) };

  try {
    // 1. Update application status
    const decorator = await decoratorCollection.findOne(filter);
    if (!decorator) return res.status(404).send({ message: "Decorator not found" });

    const result = await decoratorCollection.updateOne(filter, { $set: { status } });

    // 2. If accepted, also update their role in the users collection
    if (status === "accepted") {
      await usersCollection.updateOne(
        { email: decorator.email },
        { $set: { role: "decorator" } }
      );
    }

    res.send(result);
  } catch (error) {
    res.status(500).send({ message: "Failed to update status" });
  }
});

app.get("/decorators", checkDB, async (req, res) => {
  const { status, workStatus } = req.query;
  const page = parseInt(req.query.page) || 1;
  const size = parseInt(req.query.size) || 9;
  const filter = {};
  if (status) filter.status = status;
  if (workStatus) filter.workStatus = { $in: workStatus.split(",") };

  try {
    const count = await decoratorCollection.countDocuments(filter);
    const decorators = await decoratorCollection.find(filter).skip((page - 1) * size).limit(size).toArray();
    res.send({ decorators, count });
  } catch (error) {
    res.status(500).send({ message: "Failed to fetch decorators" });
  }
});

app.get("/decorators/top-rated", checkDB, async (req, res) => {
  const topDecorators = await decoratorCollection.find().sort({ ratings: -1 }).limit(4).toArray();
  res.send(topDecorators);
});

app.get("/", (req, res) => res.send("LuxePlan Backend Running!"));
app.all(/(.*)/, (req, res) => res.status(404).send({ message: "Route Not Found" }));

app.use((err, req, res, next) => {
  console.error("Global Error:", err);
  res.status(err.status || 500).send({ message: err.message || "Internal Server Error" });
});

app.listen(port, () => console.log(`Server running on port ${port}`));