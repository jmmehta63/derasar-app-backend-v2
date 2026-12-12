const axios = require('axios');
const FormData = require('form-data');

exports.sendWhatsAppMessage = async ({
  senderId,
  receiverId,
  messageText,
  authToken,
  mediaurl,
  uploadFile
}) => {
  if (!senderId || !receiverId || !messageText || !authToken) {
    throw new Error('Missing required WhatsApp message configuration or recipient.');
  }
//9825921404
  receiverId = '9712017991';
  const formData = new FormData();
  formData.append('senderId', senderId);
  formData.append('receiverId', receiverId);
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
