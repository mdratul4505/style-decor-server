const { MongoClient, ServerApiVersion } = require("mongodb");
require("dotenv").config();

async function seed() {
  const client = new MongoClient(process.env.URI, {
    serverApi: {
      version: ServerApiVersion.v1,
      strict: true,
      deprecationErrors: true,
    },
  });

  try {
    await client.connect();
    const db = client.db("DecorNest");

    const services = [
      {
        service_name: "Modern Living Room",
        service_category: "Living Room",
        cost: 25000,
        unit: "room",
        ratings: 4.8,
        image: "https://images.unsplash.com/photo-1583847268964-b28dc8f51f92?w=800&q=80",
        key_feature: ["3D Visualization", "Furniture Layout", "Lighting Design"],
        description: "Transform your living space into a modern masterpiece."
      },
      {
        service_name: "Minimalist Kitchen",
        service_category: "Kitchen",
        cost: 15000,
        unit: "room",
        ratings: 4.5,
        image: "https://images.unsplash.com/photo-1556911223-e153e9b18b33?w=800&q=80",
        key_feature: ["Smart Storage", "Durable Materials", "Ergonomic Layout"],
        description: "Elegant and functional kitchen designs for modern homes."
      },
      {
        service_name: "Luxury Bedroom",
        service_category: "Bedroom",
        cost: 20000,
        unit: "room",
        ratings: 4.9,
        image: "https://images.unsplash.com/photo-1560185007-c5ca9d2c014d?w=800&q=80",
        key_feature: ["Custom Wardrobes", "Ambient Lighting", "Premium Fabrics"],
        description: "Create a peaceful sanctuary for your restful nights."
      },
      {
        service_name: "Professional Office",
        service_category: "Office",
        cost: 30000,
        unit: "unit",
        ratings: 4.7,
        image: "https://images.unsplash.com/photo-1497366216548-37526070297c?w=800&q=80",
        key_feature: ["Productive Layout", "Soundproofing", "Comfortable Seating"],
        description: "Design an office that inspires productivity and focus."
      }
    ];

    const decorators = [
      {
        name: "Abdur Rahman",
        email: "rahman@decorator.com",
        specialty: "Living Room, Bedroom",
        ratings: 4.9,
        workStatus: "available",
        image: "https://i.pravatar.cc/150?u=rahman"
      },
      {
        name: "Sultana Begum",
        email: "sultana@decorator.com",
        specialty: "Kitchen, Dining",
        ratings: 4.8,
        workStatus: "available",
        image: "https://i.pravatar.cc/150?u=sultana"
      }
    ];

    const coupons = [
      {
        code: "WELCOME20",
        discountType: "percent",
        amount: 20,
        expiryDate: new Date("2026-12-31"),
        isActive: true,
        createdAt: new Date()
      }
    ];

    console.log("Seeding services...");
    await db.collection("service").insertMany(services);
    
    console.log("Seeding decorators...");
    await db.collection("decorator").insertMany(decorators);
    
    console.log("Seeding coupons...");
    await db.collection("coupons").insertMany(coupons);

    console.log("Database seeded successfully!");
  } catch (error) {
    console.error("Error seeding database:", error);
  } finally {
    await client.close();
  }
}

seed();
