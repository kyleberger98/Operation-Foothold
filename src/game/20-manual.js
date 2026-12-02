/* Field Manual, one tab per section. An entry is [title, text], text can be a function, and 'pc' marks mouse and keyboard only.
   New rules go in the matching section: difficulty, modifiers and drops under Modes, emotes under Online, settings under Controls. */
const MANUAL=[
  {id:'basics', name:'Basics', items:[
    ['Goal','Capture every enemy HQ. You lose if your own HQ falls.'],
    ['Your turn','Each unit can move once and attack once per turn. Next jumps to a unit that can still act. When you are done, tap End turn.'],
    ['Move & attack',()=>COARSE?'Tap a unit to see where it can move (blue tiles) and what it can attack (red rings). Tap a red ring to see the battle forecast, then tap again to strike. Melee units (range 1) move into the tile when they destroy its defender.':'Click a unit to see where it can move (blue tiles) and what it can attack (red rings). Point at a red ring to see the battle forecast, then click to strike. Right-click a tile to move or fire straight away. Melee units (range 1) move into the tile when they destroy its defender.'],
    ['Zone of control','A unit that moves next to an enemy unit you can see must stop there, so a line of troops can screen the units behind it. A unit that starts its turn next to an enemy can still move away. Helicopters and Recon Drones fly past and hold nobody. Ships only stop next to enemy ships, and land units, Hovercraft included, only next to enemy land units. Factions at peace or allied with you don\u2019t stop you, and neither do Landing Craft. The blue tiles always show where you can go.'],
    ['Capturing','Move a unit onto a village or enemy city, then at the start of your next turn select it and tap Capture (it uses the unit\u2019s action). The defender gets a turn to strike back.'],
    ['Fog','Cloud cover hides undiscovered land. Units and cities see 2 tiles around them. Explored ground stays on the map, but enemy units only show where you can see right now. Shaded tiles are out of sight.'],
    ['Recon','Tap any rival unit or city to inspect it. You see its stats or income, and for a unit the red zone shows where it can reach next turn. Your own units dim once they\u2019ve acted.'],
    ['Buttons','On the right: Map shows the whole board, Danger shades where enemies can strike, the lightning button is your commander power, Army lists your units and cities, and the handshake opens Diplomacy.'],
    ['Undo','In single player you can step back through this turn\u2019s moves, training, harvests and holds. Attacks, captures, supply drops, research and ending the turn are final, and so is a move, training, reward or landing that reveals new ground.'],
    ['Tutorial','Replay the guided first game any time from How to play in the menu. Your first two Quick play games keep things simple: no airdrops, no diplomacy (every rival is at war with you), and the commander power button appears on turn 4.'],
  ]},
  {id:'cities', name:'Cities', items:[
    ['Stars','Every city pays stars \u2605 at the start of your turn, and bigger cities pay more. Spend them on units, buildings, harvests and tech.'],
    ['Harvesting','Crops (2\u2605), ore (4\u2605) and oil (6\u2605) sit near cities. Harvest one inside your territory to add population. Capture gray neutral cities to claim their resources.'],
    ['City levels','Fill the population bar to level a city up for +1\u2605 income. A city needs 2 population per level to grow: 2 to reach level 2, then 4, 6 and 8 to reach level 5. Each level-up gives you a choice of two rewards: Workshop or Scouts, City walls or a War chest, Population boom or Wider borders, Command post (+3\u2605 a turn and +2 army size) or a Treasury (15\u2605 right now).'],
    ['Buildings','Tap a tile inside your territory to build. Farm (plains, +2 pop), Lumber Camp (forest, +1 pop) and Quarry (mountain, Mining, +2 pop) grow the nearby city. Port (water, Naval Doctrine) adds +1 pop and +1\u2605 a turn. Factory (Logistics, one per city) pays +1\u2605 a turn for each Farm, Camp or Quarry next to it; Market (Urban Planning, one per city) pays +1\u2605 a turn for each building next to it, up to 4 each. Buildings serve whoever holds the land.'],
    ['Develop','Select one of your cities and tap Develop to spend stars on +1 population (4\u2605 + 2\u2605 per level, once per city each turn). A level-5 city builds Barracks instead, at 20\u2605 for +1 army size, up to three per city.'],
    ['Army size','Each city supports its level + 1 units, and a Command post adds 2 more. Grow and capture cities to field a bigger army.'],
    ['Tech','Combat: Sniper, then Tank, then Artillery, plus drills, armor and self-propelled guns. Mechanized Warfare unlocks the Tank, and Tanks gain +1 DEF when attacked. It doesn\u2019t add to their return fire. Industry: Ore, then Oil, then Helicopter, plus cheaper training, +1\u2605 per city and faster gunships. Support: healing, 2\u00d7 city defense, forest camouflage, field hospitals and blast protection. Intel: +1 vision, the Flak Battery and longer artillery range. Strategic: Satellite Network (reveals the map, +1 range for Artillery and Flak, +10% damage). A tech costs 4/6/12/18\u2605 by tier, plus its tier for every city beyond your first (counted at the start of your turn). In the tech tree, dashed rings with a padlock are locked until you research the tech they branch from.'],
  ]},
  {id:'units', name:'Units', items:[
    ['Counters','Snipers get +25% vs Infantry. Tanks resist Sniper fire. Helicopters get +75% vs Tanks and resist tank guns. Flak Batteries get +75% vs Helicopters and resist their fire. A unit that resists its attacker also takes less return fire from it. Mechanized Warfare\u2019s extra Tank DEF only protects the Tank; it doesn\u2019t make it hit back harder. Artillery blasts also hit enemies next to the target for 50%.'],
    ['Faction units','Every faction has one unit nobody else can train: Aegis Field Ambulance (heals the units next to it by 4 HP each turn), Crimson Shock Troops (capture a city the turn they move in), Solaris Mortar Truck (6\u2605, range 2, moves and fires), Ghost Recon Drone (flies 4, sees 2 tiles further), Bastion Guardian (18 HP; units next to it get +30% defense), Verdant Forest Stalker (+50% attack from a forest) and Tidewatch Hovercraft (crosses water). Each needs one tech, shown on the faction card.'],
    ['Veterans','A unit with three kills can be promoted for +5 max HP and a full heal. It is free, so you can save it as an emergency heal.'],
    ['Navy','Research Naval Doctrine (Industry) and any city next to water can launch Patrol Boats (cheap, fast) and Landing Craft onto a free water tile beside it; Blue-Water Fleet adds Destroyers (range 2, +50% against ships) and Battleships (range 3). Ships sail water only. Infantry, Tanks and other short-range land units can\u2019t shoot at ships, but Snipers, Artillery, Flak and Helicopters can. To cross water, select a land unit and tap a Landing Craft next to it to board, sail it beside the shore, then tap a highlighted land tile to put the unit ashore (it can act again next turn). If the craft sinks, its passenger is lost. The Inland Sea map type puts a sea in the middle of the board.'],
    ['Danger zones',()=>'Tap the warning triangle'+(COARSE?'':' (or press D)')+' to shade every tile an enemy in sight could strike next turn.'],
    ['Sentry','Select a unit and tap Sentry to leave it on watch. The Next button and the ready count then skip it every turn until an enemy comes within 3 tiles (you get a notice) or you give it orders. Tap Wake to put it back on duty.'],
    ['Army overview','The list button on the right shows every unit (health, whether it has acted, who is aboard a Landing Craft) and every city (level, income, what it is building toward). Tap a line to jump there.'],
    ['Name plates','Each unit\u2019s name plate shows its faction\u2019s symbol: shield for Aegis, flame for Crimson, sun for Solaris, ghost for Ghost, tower for Bastion, leaf for Verdant, wave for Tidewatch. Your own units\u2019 plates have a light outline. A star after the HP number marks a veteran, and a dot means the unit can be promoted.'],
  ]},
  {id:'dip', name:'Diplomacy', items:[
    ['Diplomacy','Tap the handshake button to see every faction: who is at war with whom, their strength and their attitude to you. Offer peace (10 turns and renewable, with no attacks, captures or entering each other\u2019s territory), an alliance (shared sight, pass through each other\u2019s units, and you win together when only allies remain), gift stars or demand tribute. Declaring war before a peace runs out breaks a treaty and every faction remembers. Computer rivals judge offers by who is winning, who else threatens them and whether they trust you.'],
    ['Tribute','You can demand tribute from each rival once every 6 turns. A computer pays only if you are much stronger, never more than half its stars, and while at war only if your troops are within 3 tiles of one of its cities.'],
    ['Broken treaties','A computer rival that is much stronger than you may turn on you. First it masses troops on your border: you get a notice, and its attitude reads Massing troops. A turn or more later it declares war, breaking the treaty, and every faction remembers. Gifts and a well-defended border make this less likely. A computer ally may also leave an alliance if you pull far ahead, or if you add little once the common rival is nearly beaten.'],
    ['Commander powers','Every faction has one power you can use once per game on your own turn, with the lightning button. Aegis heals everything. Crimson deals double damage this turn. Solaris collects a turn and a half of income (9 to 30\u2605). Ghost deals +10% damage with no return fire this turn. Iron Bastion takes half damage for two rounds. Verdant adds +2 population in every city, and a fully grown city pays 4\u2605 instead. Tidewatch gets a free unit at every city: Infantry, or once it has Mechanized Warfare, Tanks at up to four cities (HQ first) and Infantry at the rest. Rivals above Easy use theirs too.'],
    ['Factions','Aegis units have +2 HP and heal while resting or on the march (free Field Medicine). Crimson pays 1\u2605 less for every unit and building. Solaris can mine from the start and pays less to harvest. Ghost sees 3 tiles and starts with Marksmanship. Iron Bastion has City Walls on every city it holds and free Fortification. For Verdant, crops give +1 population. Tidewatch starts with free Field Radio.'],
    ['Surrender','A computer rival that is down to its HQ and hopelessly outgunned gives up instead of dragging out the ending.'],
  ]},
  {id:'modes', name:'Modes', items:[
    ['Game modes','In Conquest the last faction standing wins. If no HQ has fallen for 10 turns after turn 50 (turn 60 on huge maps, turn 16 on small maps), the top score wins in 10 turns unless an HQ falls first, so a one-on-one game on a small map is over by turn 25. In Score attack, set up under Custom in the menu, you play 30 turns and the highest score wins.'],
    ['Difficulty','Set it under Custom in the menu. Easy rivals collect 60% of their income, train one unit a turn, research every other turn and are slow to attack. Normal: 80% income, two units a turn. Hard: full income, three units a turn. Brutal: 18% extra income, a richer start, four units a turn. Crazy: 35% extra, an even richer start, training in every city and research twice as fast. From Normal up, a rival with a big empire trains one unit for every two cities it holds, and one with stars to spare trains in every free city. Computer rivals play under the same fog as you: they only chase what they can see or saw in the last two turns.'],
    ['Map types','Custom setup offers Classic, Highlands (mountain ridges crossed by a few passes), Woodland (forest groves everywhere, so +50% defense is easy to find), River (a river with a few fords splits the land), Lakes (water splits the land), Inland Sea or Mirrored (both corners get the same land). You start in a random corner, and maps are picked so villages and resources split evenly between HQs.'],
    ['Modifiers','Custom setup or the online host can add No fog, Double income, No powers, Scarce stars (cities pay half income), Fortress world (every city starts with walls), Barren land (no resources outside city borders and no supply drops at the start; airdrops still come) or Turn limit (the top score wins after turn 40). Games with No fog or Double income don\u2019t earn medals.'],
    ['Supply drops','Parachuted crates hide in the fog. The first unit to step on one opens it and finds stars, a free tech, a free Infantry, a map of the area, or settlers for your nearest city.'],
    ['Airdrops','From turn 10, about every 5 turns, an airdrop is announced near the middle of the map and marked with an amber ring. It lands at the start of one player\u2019s turn, and the turn card says whose. A unit on the ring when it lands opens it, or else the first unit to reach it. It holds more than a supply drop: an advanced tech, a free Tank, +1 population in every city, or 25\u2605.'],
    ['Pass & play','Choose Custom in the menu, then Players on this device, and two to four people can share one phone or computer. After each turn a hand-off screen hides the board until the next player taps Start turn, and everyone sees only their own explored map. Any remaining rivals are played by the computer.'],
  ]},
  {id:'camp', name:'Campaign', items:[
    ['Campaign','Campaign on the title screen gives you a random map of 10, 14 or 20 regions shared between you and three rival factions. Each campaign turn you attack a region next to yours and fight a battle for it, on a map that matches the region (highlands, woodland, lakes or coast; capitals are bigger). Win and the region is yours. Hold every region to win the campaign. A map code lets a friend play the same map.'],
    ['Objectives','The card shows the objective. Conquest: take their HQ. Raid: hold a number of cities at once by a set turn, or take their HQ. Two fronts: a third rival joins and fights you both. You start with +12\u2605, and the third rival starts 4\u2605 short and without region perks. Take the defender\u2019s HQ; you can\u2019t make peace or an alliance with the defender, and if the third rival knocks it out first, take the third rival\u2019s HQ instead. Capital assault: their HQ has City Walls, a veteran guard and +3\u2605. Some battles also carry a match modifier.'],
    ['Capitals','You can only attack a rival\u2019s capital (\u2605) once you hold 2 of the regions next to it and none of its neighbours still belong to its faction. When it falls, any neighbours it still has surrender, and the rest of that faction joins its strongest rival neighbour or fights on without a capital. A rival region with only your regions around it surrenders too.'],
    ['Perks','Every region has a perk: Supply depot +3\u2605, Research station a free tech, Veteran garrison an extra veteran Infantry, Fortress walls on the HQ, Factory town +1\u2605 income, Watchtower longer sight. In a battle you get the perks of your regions next to the contested one, and the defender gets theirs plus the contested region\u2019s own. Nothing else carries over between battles.'],
    ['Rival moves','After each of your attacks the rivals move. They fight each other, and now and then one attacks a region of yours, at most once every 4 campaign turns. Defend it in a battle or give it up (not your capital: losing it ends the campaign). Win the defence and you push on into a region the attacker holds next to it. Some defences are Hold out: last the shown number of turns with at least as many cities as the attacker, or take their HQ.'],
  ]},
  {id:'online', name:'Online', items:[
    ['Online play','Choose Online on the title screen, then Host Operation, and send the invite link or the 5-letter room code to up to three friends. The host\u2019s device referees the match, so keep it online. The host can set a per-turn timer in the lobby, and everyone sees it. The lobby shows each player\u2019s rank and flag. Turn on Turn alerts (in the lobby or Settings) to get a notification when your turn starts while the game is in the background. It only works while the game is still open: once the phone closes it, no alert can arrive. On iPhone, add the game to your Home Screen first.'],
    ['Reconnecting','If a guest drops out the game retries on its own. If you drop on your turn, your seat is held for 75 seconds (less with a short turn timer), then the computer plays for you until you come back. Tap Rejoin online game on the same device, or join with the room code and your own callsign, to take your seat back. Your map is kept. From a different device, the host is asked to let you in. If the host\u2019s game closes, the host taps Resume room on the title screen, and guests reconnect on their own for about 5 minutes. If the host never returns, Export Save gives a complete save from the start of your last turn that you can play solo.'],
    ['Quick messages','The chat button sends a short quick message to everyone in the game.'],
    ['Online rematch','When an online game ends the host can tap Rematch to bring everyone back to the lobby with the same factions and settings.'],
  ]},
  {id:'rank', name:'Rank', items:[
    ['Rank and unlocks','Every finished game earns XP (more for longer games, a little extra for a win) and climbs your commander rank, 30 ranks in all. In a game with several rivals, you get your XP as soon as your HQ falls. In online games, guests get theirs when the game ends. Ranks unlock board themes, unit finishes and city flag emblems in Profile. They only change looks, never a battle.'],
    ['Looks','Choose a board theme, unit finish and city flag emblem in Profile on the title screen. More of each unlock as your rank climbs.'],
    ['Score & medals','Cities and their levels, research, your army, enemy units destroyed and factions eliminated all score points. A solo win earns one to three stars, more for a faster win, and each faction keeps its best medal for every difficulty. An allied victory is a full win only if you hold at least a third of the allies\u2019 cities or score at the end. Otherwise it earns one star, no Victory bonus and less XP.'],
  ]},
  {id:'controls', name:'Controls', items:[
    ['Enemy turns',()=>'Tap the speed pill under the banner'+(COARSE?'':' (or press F)')+' to watch enemy turns at normal speed, fast, or skip straight to your turn. The Camera button in the menu chooses whether the camera follows enemy actions you can see. If your device is set to reduce motion, the camera stays put unless you change it, and the attack shake and the tutorial\u2019s pulsing hint are off.'],
    ['Sound',()=>'The speaker button'+(COARSE?'':' (or press M)')+' mutes music and effects together. In the menu, Music (Low, On or Off) and Effects (On, Low or Off) each have their own level.'],
    ['Graphics','High or Low, in the menu. Low draws fewer trees and no grass, shadows, waves or weather, runs at 30 fps and turns off edge smoothing the next time you open the game. On a slow device the game picks Low for you the first time and says so. You can switch at any time.'],
    ['Text size','The Text button in the menu makes the cards, notices, menus and map labels bigger: Normal, Large or Larger.'],
    ['Hotkeys','Space/Enter end turn \u00b7 Tab/N next unit \u00b7 U or Ctrl+Z undo \u00b7 F enemy speed \u00b7 C center on HQ \u00b7 V whole map \u00b7 D danger zones \u00b7 P commander power \u00b7 T tech \u00b7 H manual \u00b7 M mute \u00b7 Esc closes the open panel (Army, Diplomacy, Research), then clears the selection. Space and Enter end the turn unless a panel is open or you moved to a button with Tab.','pc'],
  ]},
];
let manTab='basics';
const ovManual=document.createElement('div'); ovManual.id='ovManual'; $('ovBody').after(ovManual);
function renderManual(){
  const secs=MANUAL.map(s=>({...s, items:s.items.filter(i=>!(COARSE&&i[2]==='pc'))})).filter(s=>s.items.length);
  const cur=secs.find(s=>s.id===manTab)||secs[0];
  manTab=cur.id;
  ovManual.innerHTML='<div class="mTabs" role="tablist" aria-label="Manual sections">'+
    secs.map(s=>'<button role="tab" data-t="'+s.id+'" aria-selected="'+(s===cur)+'">'+esc(s.name)+'</button>').join('')+'</div>'+
    '<div role="tabpanel">'+cur.items.map(i=>'<div class="mEnt"><b>'+esc(i[0])+'</b>'+esc(typeof i[1]==='function'?i[1]():i[1])+'</div>').join('')+'</div>';
  ovManual.querySelectorAll('.mTabs button').forEach(b=>b.onclick=()=>{ manTab=b.dataset.t; sfx.select(); renderManual(); $('overlay').scrollTop=0; b.blur(); });
}
$('helpBtn').onclick=()=>{
  $('ovTitle').textContent='Field Manual';
  $('ovTitle').className='';
  renderManual();
  const btn=$('restart');
  btn.textContent='Close';
  btn.onclick=closeManual;
  $('ovAlt').hidden=true;
  $('overlay').classList.add('show','manual');
  $('overlay').scrollTop=0;
};
function closeManual(){ $('overlay').classList.remove('show','manual'); resetOverlayButton(); }
$('overlay').addEventListener('click',e=>{ if(e.target===$('overlay')&&$('overlay').classList.contains('manual')) closeManual(); });
function resetOverlayButton(){
  $('overlay').classList.remove('manual');
  $('ovAlt').hidden=true; $('ovRematch').hidden=true;
  const btn=$('restart');
  btn.textContent='Redeploy';
  btn.onclick=()=>{ $('overlay').classList.remove('show'); NET.leave(); showSetup(); };
  $('ovBody').style.textAlign='';
}


