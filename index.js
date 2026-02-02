require('dotenv').config();
const { Client, GatewayIntentBits, Events, REST, Routes, SlashCommandBuilder } = require('discord.js');
const fs = require('fs');
require('dotenv').config();

const TOKEN = process.env.TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

if (!TOKEN || !CLIENT_ID || !GUILD_ID) {
  console.error("Missing env vars.");
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const DATA_FILE = './coords.json';
const TAGS = ["structure", "biome", "poi", "portal", "farm", "other"];
const DIMENSIONS = ["overworld", "nether", "end"];

function loadCoords() {
  try {
    if (fs.existsSync(DATA_FILE)) return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (err) {}
  return [];
}

function saveCoords() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(coordsList, null, 2));
}

let coordsList = loadCoords();

function formatEntry(c) {
  const dim = c.dimension ? ` (${c.dimension})` : "";
  const note = c.note ? ` - ${c.note}` : "";
  return `**${c.name}**${dim}: ${c.x}, ${c.y}, ${c.z} [${c.tag}]${note}`;
}

const commands = [
  new SlashCommandBuilder().setName('ping').setDescription('Check if bot is alive'),
  new SlashCommandBuilder().setName('coords').setDescription('List saved coordinates')
    .addStringOption(opt => opt.setName('tag').setDescription('Filter by tag').addChoices(...TAGS.map(t => ({ name: t, value: t }))))
    .addStringOption(opt => opt.setName('dimension').setDescription('Filter by dimension').addChoices(...DIMENSIONS.map(d => ({ name: d, value: d })))),
  new SlashCommandBuilder().setName('addcoord').setDescription('Add a coordinate')
    .addStringOption(opt => opt.setName('name').setDescription('Location name').setRequired(true))
    .addIntegerOption(opt => opt.setName('x').setDescription('X').setRequired(true))
    .addIntegerOption(opt => opt.setName('y').setDescription('Y').setRequired(true))
    .addIntegerOption(opt => opt.setName('z').setDescription('Z').setRequired(true))
    .addStringOption(opt => opt.setName('tag').setDescription('Type').setRequired(true).addChoices(...TAGS.map(t => ({ name: t, value: t }))))
    .addStringOption(opt => opt.setName('dimension').setDescription('Dimension').addChoices(...DIMENSIONS.map(d => ({ name: d, value: d }))))
    .addStringOption(opt => opt.setName('note').setDescription('Note')),
  new SlashCommandBuilder().setName('delcoord').setDescription('Delete a coordinate')
    .addStringOption(opt => opt.setName('name').setDescription('Name to delete').setRequired(true)),
  new SlashCommandBuilder().setName('findcoord').setDescription('Search coordinates')
    .addStringOption(opt => opt.setName('search').setDescription('Search term').setRequired(true)),
  new SlashCommandBuilder().setName('nether').setDescription('Overworld to nether coords')
    .addIntegerOption(opt => opt.setName('x').setDescription('X').setRequired(true))
    .addIntegerOption(opt => opt.setName('z').setDescription('Z').setRequired(true)),
  new SlashCommandBuilder().setName('overworld').setDescription('Nether to overworld coords')
    .addIntegerOption(opt => opt.setName('x').setDescription('X').setRequired(true))
    .addIntegerOption(opt => opt.setName('z').setDescription('Z').setRequired(true)),
  new SlashCommandBuilder().setName('near').setDescription('Find nearest location')
    .addIntegerOption(opt => opt.setName('x').setDescription('X').setRequired(true))
    .addIntegerOption(opt => opt.setName('z').setDescription('Z').setRequired(true))
    .addStringOption(opt => opt.setName('dimension').setDescription('Dimension').addChoices(...DIMENSIONS.map(d => ({ name: d, value: d }))))
].map(c => c.toJSON());

async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  try {
    console.log("Registering commands...");
    await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands });
    console.log("Commands registered!");
  } catch (err) {
    console.error("Failed:", err);
  }
}

client.once(Events.ClientReady, async () => {
  console.log(`Bot online: ${client.user.tag}`);
  await registerCommands();
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const cmd = interaction.commandName;
  try {
    if (cmd === 'ping') { await interaction.reply('Pong!'); return; }
    if (cmd === 'coords') {
      let filtered = coordsList;
      const tag = interaction.options.getString('tag');
      const dim = interaction.options.getString('dimension');
      if (tag) filtered = filtered.filter(c => c.tag === tag);
      if (dim) filtered = filtered.filter(c => c.dimension === dim);
      if (!filtered.length) { await interaction.reply("No coordinates found."); return; }
      await interaction.reply(`**Coordinates:**\n${filtered.map(formatEntry).join('\n')}`);
      return;
    }
    if (cmd === 'addcoord') {
      const entry = {
        name: interaction.options.getString('name').trim(),
        x: interaction.options.getInteger('x'),
        y: interaction.options.getInteger('y'),
        z: interaction.options.getInteger('z'),
        tag: interaction.options.getString('tag'),
        dimension: interaction.options.getString('dimension') || 'overworld',
        note: interaction.options.getString('note') || null
      };
      const idx = coordsList.findIndex(c => c.name.toLowerCase() === entry.name.toLowerCase());
      if (idx >= 0) coordsList[idx] = entry; else coordsList.push(entry);
      saveCoords();
      await interaction.reply(`Added: ${formatEntry(entry)}`);
      return;
    }
    if (cmd === 'delcoord') {
      const name = interaction.options.getString('name');
      const before = coordsList.length;
      coordsList = coordsList.filter(c => c.name.toLowerCase() !== name.toLowerCase());
      if (coordsList.length === before) { await interaction.reply("Not found."); return; }
      saveCoords();
      await interaction.reply(`Deleted "${name}".`);
      return;
    }
    if (cmd === 'findcoord') {
      const search = interaction.options.getString('search').toLowerCase();
      const matches = coordsList.filter(c => c.name.toLowerCase().includes(search));
      if (!matches.length) { await interaction.reply("No matches."); return; }
      await interaction.reply(`**Results:**\n${matches.map(formatEntry).join('\n')}`);
      return;
    }
    if (cmd === 'nether') {
      const x = interaction.options.getInteger('x');
      const z = interaction.options.getInteger('z');
      await interaction.reply(`Overworld ${x}, ${z} = Nether ${Math.floor(x/8)}, ${Math.floor(z/8)}`);
      return;
    }
    if (cmd === 'overworld') {
      const x = interaction.options.getInteger('x');
      const z = interaction.options.getInteger('z');
      await interaction.reply(`Nether ${x}, ${z} = Overworld ${x*8}, ${z*8}`);
      return;
    }
    if (cmd === 'near') {
      const x = interaction.options.getInteger('x');
      const z = interaction.options.getInteger('z');
      const dim = interaction.options.getString('dimension') || 'overworld';
      const inDim = coordsList.filter(c => (c.dimension || 'overworld') === dim);
      if (!inDim.length) { await interaction.reply("No locations in that dimension."); return; }
      const sorted = inDim.map(c => ({ ...c, dist: Math.sqrt((c.x-x)**2 + (c.z-z)**2) })).sort((a,b) => a.dist - b.dist).slice(0,5);
      await interaction.reply(`**Nearest:**\n${sorted.map(c => `${formatEntry(c)} (${Math.round(c.dist)} blocks)`).join('\n')}`);
      return;
    }
  } catch (err) {
    console.error(err);
    if (!interaction.replied) await interaction.reply("Error.");
  }
});

client.login(TOKEN);
