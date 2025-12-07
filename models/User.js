const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { 
        type: String, 
        required: function() { return !this.darnaUserId; } 
    },
    role: { type: String, enum: ['Particulier', 'Admin'], default: 'Particulier' },
    score: { type: Number, default: 0 },
    isKYCValidated: { type: Boolean, default: false },
    darnaUserId: { type: String, unique: true, sparse: true }, 
    createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('User', userSchema);
