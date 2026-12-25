// Idempotent seed. Demo passwords are for local development ONLY.
const mongoose = require('mongoose');
const { connectDB } = require('./config/db');
const User = require('./models/User');
const Equipment = require('./models/Equipment');

const users = [
  { name: 'Exam Student', username: 'student1', email: 'student1@cui.edu.pk', password: 'pass1234', role: 'student' },
  { name: 'Exam Staff', username: 'staff1', email: 'staff1@cui.edu.pk', password: 'pass1234', role: 'staff' },
];

const equipment = [
  ['Digital Oscilloscope', 'Dual-channel 100 MHz oscilloscope', 'Electronics', 6, 'good'],
  ['Arduino Uno Kit', 'Arduino Uno R3 with sensors and jumper wires', 'Microcontrollers', 20, 'new'],
  ['Raspberry Pi 4 (4GB)', 'Single board computer with power supply', 'Microcontrollers', 10, 'good'],
  ['Digital Multimeter', 'Auto-ranging handheld multimeter', 'Electronics', 15, 'good'],
  ['Breadboard Set', 'Solderless breadboard with power module', 'Electronics', 30, 'fair'],
  ['Function Generator', 'Signal generator up to 10 MHz', 'Electronics', 5, 'good'],
  ['Network Switch (24-port)', 'Managed gigabit switch for networking lab', 'Networking', 4, 'good'],
  ['Soldering Station', 'Temperature controlled soldering station', 'Tools', 8, 'fair'],
];

async function run() {
  await connectDB();
  for (const u of users) {
    if (!(await User.exists({ email: u.email }))) await User.create(u);
  }
  for (const [name, description, category, qty, condition] of equipment) {
    if (!(await Equipment.exists({ name }))) {
      await Equipment.create({ name, description, category, total_quantity: qty, available_quantity: qty, condition });
    }
  }
  console.log('Seed complete');
  await mongoose.disconnect();
}

run().catch((e) => { console.error(e); process.exit(1); });
