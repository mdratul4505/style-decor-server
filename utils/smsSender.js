<<<<<<< HEAD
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
=======
const sendSMS = async (phone, message) => {
    console.log(`[MOCK SMS] To: ${phone} - Message: ${message}`);
    return { success: true };
>>>>>>> d065159e8a27a65b44fee5bddc620fc94dda3711
};

module.exports = { sendSMS };
