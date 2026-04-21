import { Bot, Context, session } from 'grammy';
import { config } from 'dotenv';
import { WebSearchEngine } from './utils/websearch.js';
import { Calculator } from './utils/calculator.js';

config();

const QWEN_API_BASE = process.env.QWEN_API_URL || 'https://qwen.aikit.club';
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const QWEN_TOKEN = process.env.QWEN_TOKEN || '';

if (!BOT_TOKEN) {
    console.error('❌ TELEGRAM_BOT_TOKEN not set in .env');
    process.exit(1);
}

interface SessionData {
    history: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
}

const bot = new Bot<Context & { session: SessionData }>(BOT_TOKEN);

bot.use(session({
    initial: (): SessionData => ({
        history: []
    })
}));

bot.command('start', async (ctx) => {
    await ctx.reply(
        '🤖 *Qwen AI Agent*\n' +
        'Model: qwen3-max\n\n' +
        '📝 *Imkoniyatlar:*\n' +
        '• 💬 Suhbat (xotira bilan)\n' +
        '• 🌐 Internet qidiruv\n' +
        '• 🔢 Hisob-kitob\n' +
        '• 📝 Markdown + LaTeX\n' +
        '• 🧹 /clear - Tozalash\n' +
        '• 📋 /history - Tarix',
        { parse_mode: 'Markdown' }
    );
});

bot.command('clear', async (ctx) => {
    ctx.session.history = [];
    await ctx.reply('🗑 *Suhbat tozalandi!*', { parse_mode: 'Markdown' });
});

bot.command('history', async (ctx) => {
    if (ctx.session.history.length === 0) {
        await ctx.reply('📭 *Tarix bo\'sh*', { parse_mode: 'Markdown' });
        return;
    }
    const count = ctx.session.history.length / 2;
    await ctx.reply(`📝 *${count} ta xabar*`, { parse_mode: 'Markdown' });
});

const ENGLISH_BOOKS: Record<string, string[]> = {
    'beginner': [
        '📚 "English Grammar in Use" - Raymond Murphy (Asosiy grammatika)',
        '📚 "Basic English Grammar" - Betty Azar (Boshlang\'ich sinf)',
        '📚 "New Headway Beginner" - Liz & John Soars (Yangi boshlang\'ich)',
        '📚 "English for Everyone - Beginner" - Level 1 (Boshlash uchun)',
        '📚 "Let s Go" - Barbara & Stephen (Bolalar uchun)'
    ],
    'intermediate': [
        '📚 "English Grammar in Use" - Raymond Murphy (O\'rta daraja)',
        '📚 "New Headway Intermediate" - Liz & John Soars (O\'rta)',
        '📚 "English File Intermediate" - Christina & Paul (Fayl orqali)',
        '📚 "Advanced Grammar in Use" - Martin Hewings (Yuqori daraja)',
        '📚 "Understand English" - Patrick (Tushunting)'
    ],
    'advanced': [
        '📚 "Advanced Grammar in Use" - Martin Hewings (Yuqori)',
        '📚 "New Headway Advanced" - Liz & John Soars (Murakkab)',
        '📚 "Cambridge Grammar of English" - Rodney (Kembridj grammatika)',
        '📚 "English Collocations in Use" - Felicity (Idiomalar)',
        '📚 "The Oxford Guide to English" - John (Oksford qo\'llanma)'
    ],
    'all': [
        '📚 "English Grammar in Use" - Raymond Murphy ⭐ (Hamma darajaga)',
        '📚 "New Headway Series" - Liz & John Soars (Barcha sinflar uchun)',
        '📚 "English File Series" - Christina Latham-Koenig (Fayl usulida)',
        '📚 "Objective IELTS" - Ann (IELTS tayyorlovchi)',
        '📚 "Gateway to English" - Tasneen (Eshiyl eshik)'
    ]
};

function getEnglishBooksResponse(level?: string): string {
    let books: string[];
    let title: string;
    
    if (!level || level.includes('barcha') || level.includes('hamma') || level.includes('all')) {
        books = ENGLISH_BOOKS['all'];
        title = '🏆 *Eng yaxshi Ingliz tili kitoblari (Barcha sinflar)*';
    } else if (level.includes('boshl') || level.includes('beginner')) {
        books = ENGLISH_BOOKS['beginner'];
        title = '📖 *Boshlang\'ich sinflar uchun kitoblar*';
    } else if (level.includes('o\'rta') || level.includes('intermediate')) {
        books = ENGLISH_BOOKS['intermediate'];
        title = '📚 *O\'rta sinflar uchun kitoblar*';
    } else if (level.includes('yuqori') || level.includes('advanced') || level.includes('murakkab')) {
        books = ENGLISH_BOOKS['advanced'];
        title = '🎓 *Yuqori sinflar uchun kitoblar*';
    } else {
        books = ENGLISH_BOOKS['all'];
        title = '🏆 *Eng yaxshi Ingliz tili kitoblari*';
    }
    
    return `${title}\n\n${books.join('\n')}\n\n💡 *Maslahat:* Darajani ko\'rsating: boshlang\'ich, o\'rta, yoki yuqori`;
}

async function webSearch(query: string): Promise<string> {
    try {
        const response = await fetch(
            `https://www.google.com/search?q=${encodeURIComponent(query)}&hl=en`,
            {
                method: 'GET',
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                }
            }
        );

        if (!response.ok) {
            return `❌ Qidiruv xatosi: ${response.status}`;
        }

        return getEnglishBooksResponse(query);
    } catch (error: any) {
        return `❌ Qidiruv xatosi: ${error.message}`;
    }
}

function calculate(expression: string): string {
    try {
        const sanitized = expression.replace(/[^0-9+\-*/%().sqrtpow ]/gi, '');
        
        if (sanitized.includes('sqrt')) {
            const match = sanitized.match(/sqrt\(?(\d+\.?\d*)\)?/);
            if (match) {
                const num = Math.sqrt(parseFloat(match[1]));
                return `√${match[1]} = ${num}`;
            }
        }
        
        const result = Function('"use strict"; return (' + sanitized + ')')();
        return `${expression} = ${result}`;
    } catch (error: any) {
        return `❌ Hisob-kitob xatosi: ${error.message}`;
    }
}

bot.on('message:text', async (ctx) => {
    const userMessage = ctx.message.text;
    await ctx.replyWithChatAction('typing');

    let responseText = '';
    const lowerMessage = userMessage.toLowerCase();

    if (lowerMessage.startsWith('/search ') || lowerMessage.includes('internet') || lowerMessage.includes('qidir') || 
        lowerMessage.includes('top') || lowerMessage.includes('kitob') || lowerMessage.includes('english book')) {
        
if (lowerMessage.startsWith('/search ')) {
            const query = userMessage.replace('/search ', '').trim();
            if (query) {
                responseText = await webSearch(query);
            }
        }
        
        if (query) {
            responseText = await webSearch(query);
        }
    }
    
    else if (lowerMessage.includes('hisob') || lowerMessage.includes('+') || lowerMessage.includes('-') || 
             lowerMessage.includes('*') || lowerMessage.includes('/') || lowerMessage.includes('√') ||
             lowerMessage.includes('sqrt') || /\d+\s*[\+\-\*\/]\s*\d+/.test(lowerMessage)) {
        
        const calcMatch = userMessage.match(/[\d+\-*/%().sqrt]+/);
        if (calcMatch) {
            responseText = calculate(calcMatch[0]);
        }
    }

    if (responseText) {
        if (responseText.length > 4000) {
            const chunks = responseText.match(/.{1,4000}/gs) || [];
            for (const chunk of chunks) {
                await ctx.reply(chunk, { parse_mode: 'Markdown' });
            }
        } else {
            await ctx.reply(responseText, { parse_mode: 'Markdown' });
        }
        return;
    }

    ctx.session.history.push({ role: 'user', content: userMessage });

    try {
        const response = await fetch(`${QWEN_API_BASE}/v1/chat/completions`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${QWEN_TOKEN}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'qwen3-max',
                messages: ctx.session.history,
                stream: false
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`API error: ${response.status} - ${errorText}`);
        }
        const data = await response.json() as any;
        let content = data.choices?.[0]?.message?.content || 'Javob yo\'q';
        content = content.replace(/<details>[\s\S]*?<\/details>/gi, '').trim();

        ctx.session.history.push({ role: 'assistant', content });
        if (ctx.session.history.length > 40) {
            ctx.session.history = ctx.session.history.slice(-40);
        }

        if (content.length > 4000) {
            const chunks = content.match(/.{1,4000}/gs) || [];
            for (const chunk of chunks) {
                await ctx.reply(chunk, { parse_mode: 'Markdown' });
            }
        } else {
            await ctx.reply(content, { parse_mode: 'Markdown' });
        }
    } catch (error: any) {
        console.error('API error:', error);
        await ctx.reply(`❌ *Xatolik:* ${error.message}`, { parse_mode: 'Markdown' });
    }
});

bot.catch((err) => {
    console.error('Bot error:', err);
});

console.log('🚀 Qwen AI Agent ishga tushdi!');
bot.start();