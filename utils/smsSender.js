const sendSMS = async (phone, message) => {
    console.log(`[MOCK SMS] To: ${phone} - Message: ${message}`);
    return { success: true };
};

module.exports = { sendSMS };
