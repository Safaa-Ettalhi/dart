const mongoose = require('mongoose');

const distributionSchema = new mongoose.Schema({
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
    beneficiary: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true },
    turn: { type: Number, required: true }, // ordre dans la rotation
    cycleNumber: { type: Number, default: 1 },
    status: { 
        type: String, 
        enum: ['pending', 'processing', 'completed', 'failed'], 
        default: 'pending' 
    },
    stripeTransferId: { type: String }, 
    completedAt: { type: Date },
    createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Distribution', distributionSchema);
