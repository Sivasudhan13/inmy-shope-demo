import mongoose from 'mongoose';

const conversationSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
      index: true,
    },
    channel: {
      type: String,
      enum: ['whatsapp', 'instagram'],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['open', 'resolved', 'pending'],
      default: 'open',
      index: true,
    },
    handlingMode: {
      type: String,
      enum: ['bot', 'human'],
      default: 'bot',
    },
    botFlowState: {
      step: { type: String, default: 'idle' },
      context: { type: mongoose.Schema.Types.Mixed, default: {} },
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    unreadCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastMessageAt: {
      type: Date,
      index: true,
    },
    lastMessagePreview: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    customerServiceWindowExpiresAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

conversationSchema.index({ businessId: 1, customerId: 1, channel: 1 }, { unique: true });

export const Conversation = mongoose.model('Conversation', conversationSchema);
