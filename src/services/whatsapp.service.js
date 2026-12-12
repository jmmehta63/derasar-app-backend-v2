const axios = require('axios');
const FormData = require('form-data');

const sendWhatsAppMessage = async ({
  senderId,
  receiverId,
  messageText,
  authToken,
  mediaurl,
  uploadFile
}, receiverOverride) => {
  if (!senderId || !receiverId || !messageText || !authToken) {
    throw new Error('Missing required WhatsApp message configuration or recipient.');
  }
  const formData = new FormData();
  formData.append('senderId', senderId);
  formData.append('receiverId', receiverOverride || receiverId);
  formData.append('messageText', messageText);
  formData.append('authToken', authToken);

  if (mediaurl && mediaurl.trim()) formData.append('mediaurl', mediaurl);
  if (uploadFile) {
    formData.append('uploadFile', uploadFile.buffer, {
      filename: uploadFile.originalname,
      contentType: uploadFile.mimetype
    });
  }

  const response = await axios.post(
    process.env.WHATSAPP_API_URL || 'https://api.botmastersender.com/api/v1/?action=send',
    formData,
    {
      headers: formData.getHeaders(),
      maxContentLength: Infinity,
      maxBodyLength: Infinity
    }
  );
  return response.data;
};

exports.sendWhatsAppMessage = (message) => sendWhatsAppMessage(message, '9712017991');
exports.sendWhatsAppMessageToRecipient = (message) => sendWhatsAppMessage(message);
