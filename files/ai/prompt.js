// What the widget page copies (IMPLEMENTATION.md / APPS.md §162): what someone
// asked for, then all of make-a-widget.md, so a chat with no web access has
// everything. No page in here, so the tests run it.

export const DISPLAYS = [['disp2', 'disp2, 160 × 128'], ['screenkey1', 'screenkey1, 128 × 128']];
export const SOURCES = [
  ['robot', 'The robot, over NetworkTables', 'The names the robot publishes', 'Elevator Height, or a full path such as /Elevator/Height'],
  ['web', 'A website or web service', 'Which one, if you know', 'The Blue Alliance, a page address…'],
  ['computer', 'This computer', 'What on it', 'The clock, a file, how busy it is…'],
  ['other', 'Somewhere else', 'Where', 'A sensor on a serial port, another program…'],
];

const FROM = {
  robot: 'The robot, over NetworkTables, as in the guide\'s script.',
  web: 'A website or web service. See "Values from somewhere else" in the guide.',
  computer: 'The computer the script runs on. See "Values from somewhere else" in the guide.',
  other: 'Somewhere else. See "Values from somewhere else" in the guide.',
};

export function widgetPrompt(guide, { want, display = 'disp2', source = 'robot', detail = '' }) {
  const about = detail.trim();
  return [
    'Write a widget for a display on my Button Board: a Python script, made the way the guide below says.',
    `# What I want\n\n${want.trim()}`,
    `# What I have\n\n- The display is a \`${display}\`.\n- The values come from: ${FROM[source]}\n- ${
      about ? `${SOURCES.find(s => s[0] === source)[2]}: ${about}${source === 'robot' ? '\n- Use those names exactly as I typed them. One that does not start with / is under /SmartDashboard.' : ''}`
        : source === 'robot' ? 'I have not said what the robot publishes. Choose sensible names, and give me the robot code that publishes them.'
          : 'I have not said more than that. Ask me if you need to.'}`,
    `# The guide\n\n${guide.trim()}\n`,
  ].join('\n\n');
}
