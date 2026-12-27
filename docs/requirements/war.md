# Mission 6

> Status: **Draft**

The missions of 0.6.0 (D-11.9), in which the war with Shinsei Biotech begins. They are based on the
[campaign outline](../product/campaigns/hartmann-valois.md). Numbers are in [values.md](values.md). The layouts, the
numbers of units and the steps are _(My call.)_. What people say is in
the [dialogue](../product/dialogue/hartmann-valois-war.md).

## REQ-WAR-001 What all three have in common

- **AC-WAR-001.1** AC-ENC-001.1, 001.5, 001.6 and 001.8 count here too, for Shinsei as for El Mandato: goals one after another, no way to
  get stuck, an opponent that follows a script, and a mission that can be won without research, boosts or hub buildings. How Run on the bank is lost is in AC-WAR-003.7.
- **AC-WAR-001.2** The player can make everything of missions 4 and 5, and also the mech, the artillery and the capacitor bank.
- **AC-WAR-001.3** A player who knows the game wins in 15 to 20 minutes, and Run on the bank in 12 to 15.
- **AC-WAR-001.4** The radio tells the player what each new unit and the capacitor bank are for, once each, when they can first make
  them.
- **AC-WAR-001.5** The harder versions of Hostile takeover and Run on the bank belong to 0.7.0, because they can only come back in
  mission 7.

## REQ-WAR-002 Hostile takeover

A camp in the jungle, and three water pumps of Shinsei's that the player takes over with repair bots.

| At the start                                                                                                                  |
| ----------------------------------------------------------------------------------------------------------------------------- |
| One mobile camp, two squads of rifle infantry, one squad of rocket infantry, one main tank, one scout vehicle, one repair bot |

- **AC-WAR-002.1** The goals are, in this order:
  1. Deploy the mobile camp
  2. Build a vehicle factory
  3. Take over the three water pumps
  4. Beat Shinsei's counter-attack
- **AC-WAR-002.2** The map is a jungle (REQ-MAP-005). Flares only cut fuel production, as in The dark edge. Nippers come for harvesters
  as in mission 3 (AC-WLD-005.1).
- **AC-WAR-002.3** The three pumps stand on three ice deposits, each with its own guards, from the weakest nearest to the player to the
  strongest. They can be taken in any order, also before goal 2 is done.
- **AC-WAR-002.4** The player's units never fire at a pump of Shinsei's by themselves, and an order to is refused with a notice, as for the tower
  in Collateral (AC-ENC-004.4).
- **AC-WAR-002.5** Goal 3 counts the deposits on which a finished pump of the player's stands, hijacked or constructed. So a pump that is
  destroyed, by anyone, can be replaced and never loses the mission. The goal is done once there are three at the same time.
- **AC-WAR-002.6** A hijacked pump brings the player water at once. Some time after each hijacking, a few of Shinsei's units set out
  from their camp to destroy it, as long as its barracks stands. Nobody comes for a pump that the player constructed.
- **AC-WAR-002.7** Shinsei's own camp is in the east. It has a camp centre, three fuel plants, a barracks, a vehicle factory, a gene
  clinic, gun turrets and guards. Raids on the player's camp come from it. Destroying it isn't a goal, and ends the raids. So does destroying its barracks, which the raids come out of.
- **AC-WAR-002.8** From the third raid on, each living unit of a raid on the player's camp has one mutation, as long as the gene clinic works. Without it,
  they come without.
- **AC-WAR-002.9** The counter-attack comes in two waves from the east edge, whether or not the camp still stands. The goal is done when
  all of its units are destroyed and the player still has a camp centre. Pumps that are lost meanwhile don't matter.

## REQ-WAR-003 Run on the bank

The first attack on the player's own city, by tamed beasts. The player defends what they have, and doesn't have to go anywhere.

| At the start                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A camp centre, two fuel plants, a substrate refinery with its harvester, a water pump, a barracks, two gun turrets; three squads of rifle infantry, one squad of rocket infantry, two main tanks, one repair bot |

- **AC-WAR-003.1** The goals are, in this order:
  1. Prepare the city for the attack
  2. Hold the city
- **AC-WAR-003.2** Goal 1 is a countdown. The player can end it early with a button, and then the attack begins. _(The button: my
  call.)_
- **AC-WAR-003.3** The map is the edge of the central city, with sand, near the hot side. Flares hurt units, and there are
  shelters (AC-MAP-004.5).
- **AC-WAR-003.4** The Dispatch tower stands in the city. So does each hub building that the player has finished, with its
  name (REQ-HUB-007, REQ-HUB-011). They do nothing in the mission, need no fuel, and repair bots can repair them. Nobody can construct
  or hijack them.
- **AC-WAR-003.5** The attack comes in five waves from the east and the south. The goal shows how many are beaten. Each wave
  says on the radio which side it comes from before it can be seen. The goal is done when all units of all waves are destroyed.
- **AC-WAR-003.6** Each wave heads for one of the hub buildings, or for the Dispatch tower if none stands. A wave whose target
  falls takes the next one nearest to it. The last wave always heads for the Dispatch tower, and a chimera is in it.
- **AC-WAR-003.7** The mission is lost when the Dispatch tower is destroyed, and in no other way. A player who has lost the camp centre can
  go on, and gets the means as in AC-ENC-001.1 when nobody is left who can fight.
- **AC-WAR-003.8** A hub building that is destroyed is damaged in the hub afterwards (AC-HUB-012.1). The player is told so on the radio
  when the first one falls.
- **AC-WAR-003.9** Started from the list of play tests, it has the hub buildings chosen in the dialog (AC-APP-010.7).

## REQ-WAR-004 Collateral, harder

It is offered as mission 6 to a player who turned Collateral down (AC-HUB-009.4). It has the map and goals of REQ-ENC-004.

- **AC-WAR-004.1** The tower has two more gun turrets, and a deployed mech at each of the two ways in.
- **AC-WAR-004.2** Two patrols of El Mandato's walk round the ridge, each on its own way. A patrol goes after whoever it sees near its way, and
  goes back to it afterwards, as guards do (D-23). The player can see their ways by watching, and attack one patrol alone.
- **AC-WAR-004.3** The raids at the camp and the waves at the tower are larger, as in values.md.
- **AC-WAR-004.4** The player starts with the same units, and can make what AC-WAR-001.2 says.
- **AC-WAR-004.5** El Mandato's artillery isn't in it, because it would end the mission from out of reach. _(My call.)_
- **AC-WAR-004.6** When a flare is announced, a patrol goes to the nearest shade and waits there until the flare is over. Then it goes on with its
  way. _(My call.)_
