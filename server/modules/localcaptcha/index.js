import { randomBytes, randomInt } from 'node:crypto';
import { createCanvas } from '@napi-rs/canvas';
import db from '../../db/connection.js';

const challenges = db.get('captchachallenges');
challenges.createIndex({ key: 1 }, { unique: true });
challenges.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export default {
  id: 'localcaptcha', kind: 'captcha', name: 'CAPTCHA local', isDefault: () => false,
  data: [], domains: () => [],
  description: {
    fr: 'Affiche un code à usage unique généré sur le serveur, sans service tiers. Prioritaire si les deux CAPTCHA sont actifs.',
    en: 'Displays a single-use code generated locally. Takes priority when both CAPTCHA modules are on.'
  },
  async challenge(purpose) {
    const id = randomBytes(24).toString('hex');
    const canvas = createCanvas(200, 60);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#edf3fa';
    ctx.fillRect(0, 0, 200, 60);
    ctx.font = 'bold 34px sans-serif';
    ctx.fillStyle = '#143a58';
    let answer = '';
    for (let i = 0; i < 6; i++) {
      const char = alphabet[randomInt(alphabet.length)];
      answer += char;
      ctx.save();
      ctx.translate(9 + i * 31, randomInt(37, 49));
      ctx.rotate(randomInt(-23, 24) / 100);
      ctx.fillText(char, 0, 0);
      ctx.restore();
    }
    ctx.strokeStyle = '#52789999';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(0, randomInt(60));
      ctx.lineTo(200, randomInt(60));
      ctx.stroke();
    }
    await challenges.insert({ key: id, purpose, answer, expires: new Date(Date.now() + 300000) });
    return { id, image: canvas.toDataURL('image/png') };
  },
  async verify(purpose, proof) {
    if (typeof proof?.id !== 'string' || typeof proof.answer !== 'string') return false;
    const query = { key: proof.id, purpose };
    const row = await challenges.findOne(query);
    return !!row && !!(await challenges.remove({ _id: row._id })).deleted &&
      row.expires > new Date() && row.answer === proof.answer.trim().toUpperCase();
  }
};
