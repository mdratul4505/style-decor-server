/**
 * Mock SMS Sender utility.
 * In a production environment, this would integrate with an SMS API provider (e.g., Twilio, Vonage).
 */

const sendSMS = async (phone, message) => {
  console.log(`\n--- [SMS SENT] ---`);
  console.log(`To: ${phone}`);
  console.log(`Message: ${message}`);
  console.log(`-------------------\n`);
  return { success: true, messageId: `mock_${Date.now()}` };
};

module.exports = { sendSMS };
