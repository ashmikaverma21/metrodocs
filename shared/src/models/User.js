const { mongoose } = require('../db');
const { ROLES } = require('../identity');

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false }, // never returned unless asked
    role: { type: String, enum: ROLES, required: true },
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', default: null },
    preferredLang: { type: String, enum: ['en', 'ml'], default: 'en' },
    isActive: { type: Boolean, default: true },
    lastLoginAt: Date,
  },
  { timestamps: true }
);

UserSchema.index({ role: 1, department: 1 });

// Shape sent to clients: no hash, no internal fields.
UserSchema.methods.toPublic = function toPublic() {
  const dept = this.department;
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    role: this.role,
    department: dept && dept._id ? { id: dept._id.toString(), name: dept.name, code: dept.code } : dept,
    preferredLang: this.preferredLang,
    isActive: this.isActive,
  };
};

module.exports = mongoose.models.User || mongoose.model('User', UserSchema);
