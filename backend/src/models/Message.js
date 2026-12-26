import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
    },
    channel: {
      type: String,
      enum: ['whatsapp', 'instagram'],
      required: true,
    },
    direction: {
      type: String,
      enum: ['inbound', 'outbound'],
      required: true,
    },
    senderType: {
      type: String,
      enum: ['customer', 'bot', 'agent'],
      required: true,
    },
    senderUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    externalMessageId: {
      type: String,
      trim: true,
      index: true,
    },
    messageType: {
      type: String,
      enum: ['text', 'image', 'interactive', 'template', 'product', 'catalog', 'system'],
      default: 'text',
    },
    content: {
      text: { type: String },
      mediaUrl: { type: String },
      interactivePayload: { type: mongoose.Schema.Types.Mixed },
      templateName: { type: String },
    },
    status: {
      type: String,
      enum: ['queued', 'sent', 'delivered', 'read', 'failed', 'received'],
      default: 'queued',
    },
    errorDetails: {
      type: mongoose.Schema.Types.Mixed,
    },
  },
  { timestamps: true }
);

messageSchema.index({ businessId: 1, conversationId: 1, createdAt: 1 });
messageSchema.index(
  { businessId: 1, externalMessageId: 1 },
  { unique: true, partialFilterExpression: { externalMessageId: { $type: 'string', $ne: '' } } }
);

export const Message = mongoose.model('Message', messageSchema);
