/**
 * Everything people say in the tutorial: the text of
 * docs/product/dialogue/hartmann-valois-tutorial.md, which is the master copy (D-32.4). Change
 * it there first. A test keeps the two the same.
 */
import type { PersonId } from './people';
import {
  type Condition,
  happened,
  noFlareComing,
  noFlareUnderWay,
  noPackLeft,
  not,
  slabProvoked,
} from './triggers';

export interface Line {
  who: PersonId;
  text: string;
}

export interface GoalText {
  /** The goal's id in the mission script, which says what has happened once it is done. */
  id: string;
  text: string;
}

export interface RadioEntry {
  /**
   * The name of the goal or trigger of the mission script at which this is sent. A way to lose
   * the mission has a trigger too, so that the right message is found.
   */
  when: string;
  /** Messages that belong together, sent one after another (AC-STO-002.3). */
  lines: readonly Line[];
  /** Drops the messages whose turn comes when this is true (AC-STO-002.5). Leave out for never. */
  tooLate?: Condition;
  /** Said when the mission is lost: shown with the result, and never sent on the radio. */
  onLoss?: true;
}

export interface MissionDialogue {
  name: string;
  briefing: readonly Line[];
  /** In the order in which they come. */
  goals: readonly GoalText[];
  radio: readonly RadioEntry[];
  /** What each person says in the hub after the mission. */
  hub: Readonly<Partial<Record<PersonId, readonly Line[]>>>;
}

/** The missions of the tutorial. */
export type TutorialMission = 'arrivalFee' | 'firstInstalment' | 'foundation';

/** The dialogue of the missions, in the order in which they are played. */
export const DIALOGUE: Readonly<Record<TutorialMission, MissionDialogue>> = {
  arrivalFee: {
    name: 'Arrival fee',
    briefing: [
      {
        who: 'brandt',
        text: "Account 7741. You're out of quarantine. Good. Quarantine is billed by the night.",
      },
      {
        who: 'brandt',
        text: "You've been assigned to Recon. You're a squad leader, because the last one isn't.",
      },
      { who: 'you', text: 'What happened to the last one?' },
      { who: 'brandt', text: 'Their contract ended.' },
      {
        who: 'brandt',
        text: 'A survey team stopped answering nine days ago. Find them, and find their recorder. The recorder is leased.',
      },
      {
        who: 'brandt',
        text: 'Now, flares. Every so often, the star throws out a burst of heat and radiation that lasts half a minute. Anyone caught in the open is slowly cooked inside their suit.',
      },
      {
        who: 'brandt',
        text: 'I will warn you twenty seconds before each one. Get everyone into the shade of a rock or a wreck, and keep them there until it is over.',
      },
      { who: 'you', text: "And if there's no shade?" },
      { who: 'brandt', text: 'Then be quick.' },
    ],
    goals: [
      { id: 'beaconReached', text: 'Reach the survey beacon' },
      { id: 'teamFound', text: 'Find the survey team' },
      { id: 'recorderDelivered', text: 'Take the recorder to the pickup point' },
    ],
    radio: [
      {
        when: 'missionStarted',
        lines: [
          {
            who: 'brandt',
            text: 'Recon, this is Dispatch. The survey beacon is east of you. Start walking.',
          },
        ],
      },
      {
        when: 'scoutAdvised',
        lines: [
          {
            who: 'dietz',
            text: "Dietz here, second squad. The scout vehicle sees furthest. I'd send it ahead.",
          },
        ],
      },
      {
        when: 'firstFlareAnnounced',
        tooLate: noFlareComing,
        lines: [
          {
            who: 'brandt',
            text: 'Flare in twenty seconds. Get into the shade. We have marked it for you.',
          },
        ],
      },
      {
        when: 'firstFlareStartedAllInShade',
        tooLate: noFlareUnderWay,
        lines: [{ who: 'dietz', text: "Everyone's in. Listen to that. Like rain on a tin roof." }],
      },
      {
        when: 'firstFlareStartedUnitInOpen',
        tooLate: noFlareUnderWay,
        lines: [
          { who: 'dietz', text: "We've got people in the open! It's cooking them in their suits!" },
        ],
      },
      {
        when: 'firstFlareEnded',
        lines: [
          {
            who: 'brandt',
            text: 'Flare over. Your time in company shade has been added to your account.',
          },
        ],
      },
      {
        when: 'beaconReached',
        lines: [
          {
            who: 'dietz',
            text: "Beacon's here. The team isn't. They left tracks, though, going east.",
          },
          { who: 'brandt', text: "Then follow them. Leave the beacon. It's paid for." },
        ],
      },
      {
        when: 'roverSeen',
        lines: [
          {
            who: 'dietz',
            text: "That's their rover. Battery's fine, doors open. They just walked away.",
          },
          {
            who: 'roux',
            text: 'Roux, from Survey. If a flare caught them, they went for shade. Try the wreck.',
          },
        ],
      },
      {
        when: 'secondFlareAnnounced',
        tooLate: noFlareComing,
        lines: [
          { who: 'brandt', text: 'Another flare in twenty seconds. The wreck will do for shade.' },
        ],
      },
      {
        when: 'teamFound',
        lines: [
          { who: 'dietz', text: 'Found them. All four, sitting in the shade. No burns. No bites.' },
          {
            who: 'dietz',
            text: "Their meters are at zero. They didn't run out of air. They ran out of credit.",
          },
          { who: 'brandt', text: 'Understood. Take the recorder to the pickup point.' },
          { who: 'dietz', text: "The recorder's still running. Somebody kept paying for that." },
        ],
      },
      {
        when: 'halfwayToPickup',
        lines: [
          { who: 'roux', text: 'When you get back, bring it to me. Not to Accounts. To me.' },
        ],
      },
      {
        when: 'recorderDelivered',
        lines: [
          { who: 'brandt', text: 'Recon, you are back. Leave nothing behind in the vehicle.' },
        ],
      },
      {
        when: 'missionLost',
        onLoss: true,
        lines: [{ who: 'brandt', text: 'Recon? … Recon. Closing account 7741.' }],
      },
    ],
    hub: {
      dietz: [
        { who: 'dietz', text: "Sit down, boss. Sitting's free until six." },
        { who: 'you', text: 'Did you know them?' },
        {
          who: 'dietz',
          text: 'The survey team? Ilmari owed me a week of coffee. Careful people. Good people.',
        },
        {
          who: 'dietz',
          text: "That's what I can't put down. They did it all right. Found shade, stayed put, called it in.",
        },
        { who: 'you', text: 'And somebody answered?' },
        { who: 'dietz', text: 'Something did. It offered them a payment plan.' },
        { who: 'dietz', text: 'Check your meter before you sleep. Everyone here does.' },
      ],
      penrose: [
        {
          who: 'penrose',
          text: "Account 7741! Sign here, here and here. That's the suit, the boots and the pen.",
        },
        { who: 'you', text: 'I already paid for the suit.' },
        {
          who: 'penrose',
          text: "You paid to hire it. Giving it back costs extra. So does keeping it. I don't write the rules, I only laminate them.",
        },
        {
          who: 'penrose',
          text: 'Four suits came back with you today. Cleaned, patched, and on the shelf again by next shift.',
        },
        { who: 'you', text: 'Someone is going to wear those?' },
        { who: 'penrose', text: 'Someone lands on Thursday.' },
        {
          who: 'penrose',
          text: "Here. A new air filter, off the books. Don't thank me, there's a form for that.",
        },
      ],
      roux: [
        { who: 'roux', text: 'You brought it to me and not to Accounts. Thank you.' },
        {
          who: 'roux',
          text: 'It went on recording for days after they died. It was the only thing out there still in credit.',
        },
        { who: 'you', text: 'What did it record?' },
        {
          who: 'roux',
          text: 'Fuel. A huge deposit, just under the crust. They had found exactly what they were sent to find.',
        },
        {
          who: 'roux',
          text: 'And something else. Little tremors, every few hours, closer to the wreck each time. Then they stop, all at once. As if something was listening.',
        },
        { who: 'you', text: 'What was it?' },
        { who: 'roux', text: 'I would like to say geology.' },
      ],
    },
  },
  firstInstalment: {
    name: 'First instalment',
    briefing: [
      {
        who: 'brandt',
        text: 'The recorder shows a fuel deposit to the east. The board is delighted. I am told there was a noise.',
      },
      {
        who: 'brandt',
        text: 'Go there, repair the survey rig, and protect it until it has a reading. You get a repair bot for that, and rocket infantry in case of company.',
      },
      { who: 'you', text: 'What kind of company?' },
      {
        who: 'brandt',
        text: 'Dr Roux says wildlife. The board says there is no wildlife, because it would affect the valuation.',
      },
      {
        who: 'brandt',
        text: 'The small ones come in packs. Rifles deal with those. If you meet a big one, leave it alone and it will leave you alone.',
      },
      { who: 'you', text: 'And the survey team?' },
      { who: 'brandt', text: 'The case is closed. Their families have been invoiced.' },
    ],
    goals: [
      { id: 'depositFound', text: 'Find the fuel deposit' },
      { id: 'rigRepaired', text: 'Repair the survey rig' },
      { id: 'readingDone', text: 'Protect the rig until it has a reading' },
      { id: 'patrolDefeated', text: 'Defeat the El Mandato patrol' },
      { id: 'ridgeReached', text: 'Look over the east ridge' },
    ],
    radio: [
      {
        when: 'missionStarted',
        lines: [
          {
            who: 'brandt',
            text: 'Recon, the deposit is east of you. The rig is on site, in a manner of speaking.',
          },
        ],
      },
      {
        when: 'slabSeen',
        tooLate: happened('slabProvoked'),
        lines: [
          { who: 'dietz', text: 'That boulder just blinked. Nobody shoot it. Nobody go near it.' },
        ],
      },
      {
        when: 'slabProvoked',
        tooLate: not(slabProvoked),
        lines: [{ who: 'dietz', text: "It's up! It's slow, so back off and keep shooting!" }],
      },
      {
        when: 'firstPackSeen',
        tooLate: noPackLeft,
        lines: [
          { who: 'dietz', text: 'Nippers! Small and fast! Rifles to the front, rockets behind!' },
        ],
      },
      {
        when: 'firstPackDead',
        lines: [
          {
            who: 'roux',
            text: 'They came up out of the ground? Interesting. Please try not to be eaten.',
          },
        ],
      },
      {
        when: 'depositFound',
        lines: [
          {
            who: 'dietz',
            text: "Found the rig. It's got more holes than a loan agreement. Bot, you're up.",
          },
        ],
      },
      {
        when: 'rigRepaired',
        lines: [
          {
            who: 'brandt',
            text: 'The rig is drilling. It needs four minutes. Do not let anybody chew on it.',
          },
        ],
      },
      {
        when: 'secondPackSeen',
        tooLate: noPackLeft,
        lines: [{ who: 'dietz', text: 'More of them, from the north! Stay close to the rig!' }],
      },
      {
        when: 'readingHalfway',
        tooLate: happened('readingDone'),
        lines: [
          {
            who: 'roux',
            text: "They run straight past you. I don't think you're what they're angry at.",
          },
        ],
      },
      {
        when: 'readingDone',
        lines: [
          {
            who: 'brandt',
            text: 'We have a reading. The board is applauding. Wait. Vehicles, from the east.',
          },
          {
            who: 'brandt',
            text: 'Two rocket squads are on their way to you. The transport is on your account.',
          },
        ],
      },
      {
        when: 'patrolSeen',
        tooLate: happened('patrolDefeated'),
        lines: [
          {
            who: 'mandato',
            text: 'Squatters. This ground belongs to El Mandato. So does the next hill.',
          },
          {
            who: 'dietz',
            text: "Rifles on their infantry, rockets on that tank. Don't mix it up!",
          },
        ],
      },
      {
        when: 'patrolDefeated',
        tooLate: happened('ridgeReached'),
        lines: [
          {
            who: 'brandt',
            text: 'Patrol down. Now take a look over the east ridge, Recon. Quietly.',
          },
        ],
      },
      {
        when: 'ridgeReached',
        lines: [
          { who: 'dietz', text: "… Boss. That's no patrol down there. That's an army." },
          {
            who: 'dietz',
            text: "They've got roads. They've got street lights. How long have they been here?",
          },
          { who: 'brandt', text: "Longer than us. Come home. Don't let them count you." },
        ],
      },
      {
        when: 'rigDestroyed',
        onLoss: true,
        lines: [
          {
            who: 'brandt',
            text: 'The rig is gone. It was worth more than all of you. I did not write that rule.',
          },
        ],
      },
      {
        when: 'everyUnitLost',
        onLoss: true,
        lines: [
          {
            who: 'brandt',
            text: 'Recon? … I will tell the board it was wildlife. They will not like that.',
          },
        ],
      },
    ],
    hub: {
      dietz: [
        {
          who: 'dietz',
          text: 'I counted forty tanks. Then I stopped, because it was not helping.',
        },
        { who: 'you', text: 'Have you fought them before?' },
        {
          who: 'dietz',
          text: "Back on Earth. I was on the side that won. You can tell by how well I'm doing.",
        },
        {
          who: 'dietz',
          text: "They volunteer, you know. That lot out there. They don't owe anybody anything. They just believe it.",
        },
        { who: 'you', text: 'Is that worse?' },
        { who: 'dietz', text: "Ask me when one of them's pointing a tank at you for free." },
      ],
      penrose: [
        {
          who: 'penrose',
          text: 'Two rocket squads, transport, one way. Would you like that itemised, or as a single lump of sadness?',
        },
        { who: 'you', text: "You're enjoying this." },
        {
          who: 'penrose',
          text: "I'm six years into a two-year contract. You find your fun in the stationery.",
        },
        {
          who: 'penrose',
          text: 'Now, listen. A big order came through. Walls, turrets, a whole camp. My signature, your name.',
        },
        { who: 'you', text: 'Why my name?' },
        {
          who: 'penrose',
          text: "If it burns down, it was yours. If it doesn't, it was theirs. Congratulations on the camp.",
        },
      ],
      roux: [
        {
          who: 'roux',
          text: 'I listened to the rig while you protected it. When the drill stopped, the animals stopped. Within a second.',
        },
        { who: 'you', text: "They don't like the noise?" },
        {
          who: 'roux',
          text: 'Perhaps. I wrote "perhaps" in my report. It came back with the word taken out.',
        },
        {
          who: 'roux',
          text: 'And the big one you met. There is crust growing on its back. The same crust we are about to harvest.',
        },
        { who: 'you', text: 'Is that bad?' },
        { who: 'roux', text: 'It is interesting. Out here, that is usually the same thing.' },
      ],
    },
  },
  foundation: {
    name: 'Foundation',
    briefing: [
      {
        who: 'brandt',
        text: 'The board has read your report about El Mandato and has decided to be brave. You will be building a camp.',
      },
      {
        who: 'brandt',
        text: 'Deploy the mobile camp. Then a fuel plant, a refinery and a water pump. Then barracks and turrets. And walls, if you are fond of anything.',
      },
      { who: 'you', text: 'What are we up against?' },
      { who: 'brandt', text: 'A flare, says the forecast. El Mandato, says the dust on the road.' },
      {
        who: 'brandt',
        text: 'Build more fuel plants than you need. A flare halves what they make, and turrets without fuel are sculptures.',
      },
      {
        who: 'brandt',
        text: 'A camp centre can never move again once it stands. Nor, under your contract, can you.',
      },
    ],
    goals: [
      { id: 'campDeployed', text: 'Deploy the mobile camp' },
      { id: 'plantAndRefineryBuilt', text: 'Build a fuel plant and a refinery' },
      { id: 'pumpAndBarracksBuilt', text: 'Build a water pump and barracks' },
      { id: 'turretsBuilt', text: 'Build two gun turrets' },
      { id: 'flareSurvived', text: 'Get through the flare' },
      { id: 'raidDefeated', text: "Defeat El Mandato's raid" },
    ],
    radio: [
      {
        when: 'missionStarted',
        lines: [
          {
            who: 'brandt',
            text: 'Pick a spot and deploy. The camp centre never moves again, so choose wisely.',
          },
        ],
      },
      {
        when: 'campDeployed',
        lines: [
          {
            who: 'penrose',
            text: 'One camp centre, signed for. Fuel plant next, or nothing else switches on.',
          },
        ],
      },
      {
        when: 'refineryFinished',
        lines: [
          {
            who: 'roux',
            text: 'The harvester is out. Tell me if anything takes an interest in it.',
          },
        ],
      },
      {
        when: 'firstPackSeen',
        lines: [
          { who: 'dietz', text: "Nippers! They're ignoring us! They're going for the harvester!" },
        ],
      },
      {
        when: 'thirdPackSeen',
        lines: [
          {
            who: 'dietz',
            text: 'The more we dig, the more of them come. Walls, boss. I like walls.',
          },
        ],
      },
      {
        when: 'firstFlareAnnounced',
        tooLate: noFlareComing,
        lines: [
          {
            who: 'brandt',
            text: 'Flare in twenty seconds. Infantry into the shade, and check your fuel.',
          },
        ],
      },
      {
        when: 'turretsStopped',
        tooLate: noFlareUnderWay,
        lines: [
          {
            who: 'dietz',
            text: 'Turrets are dead! No fuel! We need another plant when this is over!',
          },
        ],
      },
      {
        when: 'flareEndedTurretsRunning',
        lines: [
          {
            who: 'dietz',
            text: 'Lights went dim, but the turrets kept turning. Somebody here can count.',
          },
        ],
      },
      {
        when: 'firstWaveSetOut',
        lines: [
          {
            who: 'brandt',
            text: 'El Mandato are on the road with infantry. They know where you live now.',
          },
        ],
      },
      {
        when: 'firstWaveSeen',
        lines: [
          {
            who: 'mandato',
            text: 'You were told whose ground this is. We will not send a letter.',
          },
        ],
      },
      {
        when: 'secondWaveSetOut',
        lines: [{ who: 'brandt', text: 'Second wave, and this one has a tank. Use your rockets.' }],
      },
      {
        when: 'onlyHarvesterLost',
        lines: [
          {
            who: 'penrose',
            text: 'New harvester on its way. The old one stays on your account, naturally.',
          },
        ],
      },
      {
        when: 'raidDefeated',
        lines: [
          {
            who: 'dietz',
            text: "That's the last of them, and we're still standing. I could get used to this.",
          },
          {
            who: 'roux',
            text: 'The animals are back at the field. Not attacking. Just standing round it.',
          },
          { who: 'brandt', text: 'Well done, Recon. The camp is yours. So is its mortgage.' },
        ],
      },
      {
        when: 'campLost',
        onLoss: true,
        lines: [{ who: 'brandt', text: 'The camp is gone. The mortgage is not.' }],
      },
    ],
    hub: {
      dietz: [
        {
          who: 'dietz',
          text: 'Your own camp. Look at you. Do I salute, or do I ask for a day off?',
        },
        { who: 'you', text: 'Which would you prefer?' },
        { who: 'dietz', text: "The day off isn't real. I'll salute." },
        {
          who: 'dietz',
          text: "We got four new ones on Thursday. One of them's wearing Ilmari's boots. I didn't say anything.",
        },
        {
          who: 'dietz',
          text: "You'll be the one sending them out soon. Just tell them about the meter.",
        },
      ],
      penrose: [
        {
          who: 'penrose',
          text: 'Good news! Your camp passed its inspection, so now it can be insured.',
        },
        { who: 'you', text: 'And the bad news?' },
        { who: 'penrose', text: 'Now it can be insured. First payment is due yesterday.' },
        {
          who: 'penrose',
          text: "There's talk of a promotion for you. Better pay, and a room with a window.",
        },
        { who: 'you', text: 'What does the window look out on?' },
        { who: 'penrose', text: 'My stores. We can wave.' },
      ],
      roux: [
        {
          who: 'roux',
          text: 'Every field we open, they come. They stand round it like people round an accident.',
        },
        { who: 'you', text: 'What do you think it means?' },
        { who: 'roux', text: 'I think we took something, and they noticed.' },
        { who: 'roux', text: 'Officially, I think it is an excellent field.' },
      ],
      brandt: [
        {
          who: 'brandt',
          text: 'El Mandato hold everything between us and the east. The board would like a way round it.',
        },
        {
          who: 'brandt',
          text: 'There are two. You will like neither. Your next contract is being drawn up.',
        },
      ],
    },
  },
};
