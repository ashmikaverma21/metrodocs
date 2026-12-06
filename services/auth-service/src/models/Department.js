const { mongoose } = require('@metrodocs/shared');

const DepartmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },   // "Engineering"
    code: { type: String, required: true, unique: true, uppercase: true, trim: true }, // "ENG"
    keywords: [{ type: String, lowercase: true, trim: true }], // hints for the AI classifier
    headUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // escalation target
  },
  { timestamps: true }
);

module.exports = mongoose.models.Department || mongoose.model('Department', DepartmentSchema);
