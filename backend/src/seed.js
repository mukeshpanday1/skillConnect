import bcrypt from 'bcryptjs';
import { initializeExcelStore, newObjectId } from './store/excelStore.js';
import { User } from './models/User.js';
import { Post } from './models/Post.js';

const people = [
  { name: 'Ramesh Kumar', city: 'Delhi', coords: [77.209, 28.6139], skill: 'Driver', category: 'Driver', rates: { hourly: 150, daily: 900, monthly: 18000, yearly: 210000 }, rating: [4.8, 120] },
  { name: 'Suresh Yadav', city: 'Delhi', coords: [77.23, 28.62], skill: 'Driver', category: 'Driver', rates: { hourly: 120, daily: 800, monthly: 16000 }, rating: [4.2, 30] },
  { name: 'Imran Khan', city: 'Mumbai', coords: [72.8777, 19.076], skill: 'Driver', category: 'Driver', rates: { hourly: 200, daily: 1100, monthly: 22000 }, rating: [4.9, 12] },
  { name: 'Anita Sharma', city: 'Bengaluru', coords: [77.5946, 12.9716], skill: 'Software Engineer', category: 'Technology', rates: { hourly: 1500, daily: 10000, monthly: 200000 }, rating: [4.7, 55] },
  { name: 'Mohan Lal', city: 'Delhi', coords: [77.2, 28.65], skill: 'Carpenter', category: 'Home Services', rates: { hourly: 250, daily: 1500, monthly: 30000 }, rating: [4.5, 40] },
  { name: 'Dr. Priya Singh', city: 'Pune', coords: [73.8567, 18.5204], skill: 'Doctor', category: 'Healthcare', rates: { hourly: 1000, daily: 6000 }, rating: [4.95, 210] },
  { name: 'Vikas Painter', city: 'Mumbai', coords: [72.88, 19.08], skill: 'Painter', category: 'Home Services', rates: { hourly: 200, daily: 1200 }, rating: [4.0, 18] },
];

const showcases = [
  { caption: 'On time, every time. Safe city rides and outstation trips available.', image: 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=1200&q=85' },
  { caption: 'Helping people get where they need to be with a smooth, comfortable ride.', image: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=85' },
  { caption: 'Dependable city and outstation trips with a smooth, comfortable ride.', image: 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=1200&q=85' },
  { caption: 'Building thoughtful digital experiences, one feature at a time.', image: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1200&q=85' },
  { caption: 'Made by hand, finished with care. Custom furniture and repairs.', image: 'https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=1200&q=85' },
  { caption: 'Compassionate care and practical health guidance for every family.', image: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=1200&q=85' },
  { caption: 'A fresh coat of color can make a place feel brand new.', image: 'https://images.unsplash.com/photo-1562259949-e8e7689d7828?auto=format&fit=crop&w=1200&q=85' },
];

const demoAvatars = [
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=256&h=256&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=256&h=256&q=80',
  'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=256&h=256&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=256&h=256&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=256&h=256&q=80',
  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=256&h=256&q=80',
  'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=256&h=256&q=80',
];

await initializeExcelStore();
const password = await bcrypt.hash('Password123', 11);

for (const [i, p] of people.entries()) {
  const email = `demo${i + 1}@skillconnect.test`;
  const [avg, count] = p.rating;
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({
      name: p.name,
      email,
      password,
      emailVerified: true,
      phone: `+91900000000${i}`,
      city: p.city,
      country: 'India',
      bio: `Experienced ${p.skill} available for hire.`,
      location: { type: 'Point', coordinates: p.coords },
      skills: [{ _id: newObjectId(), name: p.skill, category: p.category, experienceYears: 5, currency: 'INR', rates: p.rates }],
      ratingCount: count,
      ratingSum: avg * count,
      ratingAvg: avg,
      ratingScore: (avg * count + 17.5) / (count + 5),
      completedJobs: count,
    });
  }
  if (!user.avatar) {
    user.avatar = demoAvatars[i];
    await user.save();
  }
  if (!(await Post.exists({ author: user._id }))) {
    await Post.create({
      author: user._id,
      images: [showcases[i].image],
      caption: showcases[i].caption,
      skillTag: p.skill,
      likes: [],
      likeCount: 0,
    });
  }
}
console.log('Seeded demo providers and showcase posts (password: Password123)');
