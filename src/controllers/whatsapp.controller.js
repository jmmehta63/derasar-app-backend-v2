const whatsappService = require('../services/whatsapp.service');

/**
 * Send WhatsApp message with optional file attachment
 */
exports.sendMessage = async (req, res) => {
  try {
    const { senderId, receiverId, messageText, authToken, mediaurl } = req.body;
    if (!senderId || !receiverId || !messageText || !authToken) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: senderId, receiverId, messageText, authToken'
      });
    }

    const data = await whatsappService.sendWhatsAppMessage({
      senderId,
      receiverId,
      messageText,
      authToken,
      mediaurl,
      uploadFile: req.file
    });

    res.status(200).json({
      success: true,
      message: 'WhatsApp message sent successfully',
      data
    });
  } catch (error) {
    console.error('Error sending WhatsApp message:', error.response?.data || error.message);

    res.status(error.response?.status || 500).json({
      success: false,
      message: 'Failed to send WhatsApp message',
      error: error.response?.data || error.message
    });
  }
};
