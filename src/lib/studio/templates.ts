// The usual steps for each service. A new project starts with these and can
// then be changed freely. [title, days after the start, shown to the client]
type Step = [string, number, boolean?];

const START: Step[] = [["Kick-off call", 2, true], ["Collect everything we need", 5]];
const END = (d: number): Step[] => [["Final check with the client", d, true], ["Hand over and ask for a review", d + 3, true]];

const STEPS: Record<string, Step[]> = {
  "ai-video": [["Script and storyboard", 7, true], ["Voice and visuals", 12], ["First cut", 16, true], ["Changes and captions", 20], ...END(22)],
  web: [["Site map and page list", 7, true], ["Homepage design", 12, true], ["Design the other pages", 18, true], ["Build the site", 28], ["Add content and search basics", 32], ["Test on phones and computers", 35], ["Final check with the client", 37, true], ["Launch", 38, true], ["Hand over and ask for a review", 40, true]],
  branding: [["Research and direction", 7, true], ["First logo ideas", 12, true], ["Refine the chosen idea", 17, true], ["Colours, type and brand guide", 23, true], ...END(26)],
  marketing: [["Goals, audience and budget", 6, true], ["Campaign plan", 10, true], ["Write and design the first set", 15, true], ["Set up tracking", 16], ["Launch", 18, true], ["First results report", 32, true]],
  dev: [["Agree what it must do", 7, true], ["Screens and flow", 14, true], ["Build the core", 30], ["Working preview", 32, true], ["Finish the remaining features", 45], ["Testing and security checks", 50], ...END(52)],
  ai: [["Map the current process", 6, true], ["Design the automation", 10, true], ["Build and connect", 18], ["Test with real examples", 22, true], ["Train the team", 25, true], ...END(27)],
  systems: [["Review the current setup", 7, true], ["Plan the new setup", 12, true], ["Set up and move data", 22], ["Test everything", 26], ["Train the team", 28, true], ...END(30)],
  content: [["Topics and calendar", 6, true], ["First batch", 12, true], ["Changes", 15], ["Schedule or publish", 17, true], ...END(20)],
  consulting: [["Review and questions", 6, true], ["Findings", 12, true], ["Written plan", 16, true], ["Walk through the plan", 18, true]],
};

const OTHER: Step[] = [["Agree the plan", 6, true], ["First version", 14, true], ["Changes", 20], ...END(23)];

const QUESTIONS = [
  "What does a good result look like for you?",
  "Who are your customers, and what do they usually ask first?",
  "Who approves the work on your side, and how do we reach them?",
  "Are there any dates we must not miss?",
];
const EXTRA: Record<string, string[]> = {
  web: ["Which websites do you like, and why?", "Where are your domain and hosting? Please do not send passwords here.", "Do you have your logo, photos and text ready to share?"],
  branding: ["Which three words should people use to describe you?", "Which brands do you like or dislike?"],
  marketing: ["What have you tried before, and what happened?", "What is your monthly advertising budget?"],
  "ai-video": ["Where will the videos be used?", "Do you have footage, music or a voice you want to use?"],
  dev: ["Which tools must this connect to?", "Who will use it, and roughly how many people?"],
  systems: ["Which tools do you use today?", "What takes your team the most time each week?"],
  ai: ["Which repeated task should we remove first?", "Which tools hold the information it needs?"],
};

export const stepsFor = (serviceId?: string) => [...START, ...(STEPS[serviceId ?? ""] ?? OTHER)];
export const questionsFor = (serviceId?: string) => [...QUESTIONS, ...(EXTRA[serviceId ?? ""] ?? [])];
