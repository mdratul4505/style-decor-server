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