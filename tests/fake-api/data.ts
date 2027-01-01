import type {
  APIKeysResponse, CityTaxData, Client, Floor, MovementDTO, RoomRate, RoomType,
} from "../../src/api";
import type { TileColor } from "../../src/redux/tilesSlice";

/** "Today" in the tests. The thirty days shown by the calendar include the switch to daylight saving time (March 28). */
export const NOW = "2027-03-10T10:00:00+01:00";
export const TODAY = "2027-03-10";

export type FakeTile = {
  id: string,
  from: string,
  nights: number,
  roomType: string,
  rateId: string,
  roomId?: number,
  clients: Client[],
};

export type FakeBooking = {
  id: string,
  status: "new" | "modified" | "cancelled",
  name: string,
  lastModified: string,
  from: string,
  to: string,
  deposit: number,
  depositConfirmed: boolean,
  isBankTransfer: boolean,
  color?: TileColor,
  tiles: FakeTile[],
};

export type FakeData = {
  user: { username: string, visibleName?: string, password: string, structure: string, themeColor?: string },
  roomTypes: RoomType[],
  roomRates: RoomRate[],
  floors: Floor[],
  bookings: FakeBooking[],
  cityTax: CityTaxData,
  istat: MovementDTO,
  provinces: string[],
  countries: string[],
  apiKeys: APIKeysResponse,
};

/** Every person here is made up. Names contain HTML entities where the real booking service sends them. */
export function createData(): FakeData {
  return {
    user: { username: "reception", visibleName: "Reception", password: "fake-password", structure: "Hotel di Prova" },
    roomTypes: [
      { name: "Camera Singola", minOccupancy: 1, maxOccupancy: 1 },
      { name: "Camera Matrimoniale", minOccupancy: 1, maxOccupancy: 2 },
      { name: "Camera Tripla", minOccupancy: 2, maxOccupancy: 3 },
      { name: "Suite", minOccupancy: 2, maxOccupancy: 4 },
    ],
    roomRates: [
      { rateId: "rate-bb", minOccupancy: 1, maxOccupancy: 4, baseBoard: "BB" },
      { rateId: "rate-hb", minOccupancy: 1, maxOccupancy: 4, baseBoard: "HB" },
      { rateId: "rate-ro", minOccupancy: 1, maxOccupancy: 4, baseBoard: "RO" },
    ],
    floors: [
      {
        id: 1, name: "piano terra", rooms: [
          { id: 1, floorId: 1, number: "101", type: "Camera Singola" },
          { id: 2, floorId: 1, number: "102", type: "Camera Matrimoniale" },
          { id: 3, floorId: 1, number: "103", type: "Camera Matrimoniale" },
        ]
      },
      {
        id: 2, name: "primo piano", rooms: [
          { id: 4, floorId: 2, number: "201", type: "Camera Tripla" },
          { id: 5, floorId: 2, number: "202", type: "Suite" },
        ]
      },
    ],
    bookings: [
      // plain booking in the right room
      booking("1", "Mario Rossi", "2027-03-10", 3, "booking1", [
        { roomType: "Camera Matrimoniale", roomId: 2, rateId: "rate-bb", people: ["Mario Rossi", "Carla Rossi"] },
      ]),
      // started before the first day shown
      booking("2", "Giulia Bianchi", "2027-03-08", 4, "booking2", [
        { roomType: "Camera Tripla", roomId: 4, rateId: "rate-hb", people: ["Giulia Bianchi", "Marco Bianchi", "Sara Bianchi"] },
      ]),
      // too many people for the room
      booking("3", "Luca D&#39;Angelo", "2027-03-14", 2, "booking3", [
        { roomType: "Camera Matrimoniale", roomId: 1, rateId: "rate-bb", people: ["Luca D&#39;Angelo", "Nicol&#242; D&#39;Angelo"] },
      ]),
      // room of another type
      booking("4", "Anna Verdi", "2027-03-15", 3, "booking4", [
        { roomType: "Camera Matrimoniale", roomId: 4, rateId: "rate-ro", people: ["Anna Verdi", "Piero Verdi"] },
      ]),
      // two rooms, one of them not assigned
      booking("5", "Famiglia Esposito", "2027-03-12", 3, "booking5", [
        { roomType: "Suite", roomId: 5, rateId: "rate-hb", people: ["Ciro Esposito", "Rosa Esposito", "Gennaro Esposito", "Ida Esposito"] },
        { roomType: "Camera Tripla", rateId: "rate-hb", people: ["Assunta Esposito", "Vito Esposito", "Pina Esposito"] },
      ]),
      // bank transfer that has not arrived
      booking("6", "Hans Müller", "2027-03-17", 3, "booking6", [
        { roomType: "Camera Matrimoniale", roomId: 2, rateId: "rate-bb", people: ["Hans Müller", "Ute Müller"] },
      ], { deposit: 150, isBankTransfer: true, depositConfirmed: false }),
      // long name in a short tile
      booking("7", "Maria Teresa Colonna", "2027-03-20", 1, "booking7", [
        { roomType: "Camera Matrimoniale", roomId: 3, rateId: "rate-bb", people: ["Maria Teresa Colonna"] },
      ]),
      // across the switch to daylight saving time
      booking("8", "Pierre Dupont", "2027-03-27", 3, "booking8", [
        { roomType: "Camera Matrimoniale", roomId: 3, rateId: "rate-bb", people: ["Pierre Dupont", "Claire Dupont"] },
      ]),
      // ends after the last day shown
      booking("9", "Elena Ricci", "2027-04-06", 6, "booking1", [
        { roomType: "Suite", roomId: 5, rateId: "rate-bb", people: ["Elena Ricci", "Dario Ricci"] },
      ]),
      booking("10", "Sofia Greco", "2027-03-16", 3, "booking2", [
        { roomType: "Camera Matrimoniale", rateId: "rate-ro", people: ["Sofia Greco", "Ugo Greco"] },
      ]),
      booking("11", "Paolo Neri", "2027-03-11", 1, "booking3", [
        { roomType: "Camera Singola", roomId: 1, rateId: "rate-bb", people: ["Paolo Neri"] },
      ], { status: "cancelled" }),
    ],
    cityTax: { standard: 42, children: 5, over10Days: 3 },
    istat: {
      date: "2027-03-09",
      prevTotal: 10,
      movements: [
        { italia: true, targa: "MI", arrivi: 2, partenze: 1 },
        { italia: true, targa: "RM", arrivi: 0, partenze: 3 },
        { italia: false, targa: "Germania", arrivi: 4, partenze: 0 },
      ],
    },
    provinces: ["BO", "MI", "NA", "RM", "TO"],
    countries: ["Austria", "Francia", "Germania", "Svizzera"],
    apiKeys: {
      iperbookingHotel: "fake-hotel",
      iperbookingUsername: "fake-iperbooking-user",
      iperbookingPassword: "fake-iperbooking-password",
      asUtente: "fake-police-user",
      asPassword: "fake-police-password",
      asWsKey: "fake-police-key",
      c59Username: "fake-istat-user",
      c59Password: "fake-istat-password",
      c59Struttura: 1234,
    },
  };
}

type TileInput = { roomType: string, roomId?: number, rateId: string, people: string[] };

function booking(
  id: string, name: string, from: string, nights: number, color: TileColor, tiles: TileInput[], extra: Partial<FakeBooking> = {}
): FakeBooking {
  return {
    id,
    status: "new",
    name,
    lastModified: "2027-02-01",
    from,
    to: addDays(from, nights),
    deposit: 0,
    depositConfirmed: false,
    isBankTransfer: false,
    color,
    tiles: tiles.map(({ people, ...tile }, tileIndex) => ({
      ...tile,
      id: `${id}-${tileIndex + 1}`,
      from,
      nights,
      clients: people.map((person, index) => client(`${id}-${tileIndex + 1}-${index + 1}`, id, person, index)),
    })),
    ...extra,
  };
}

function client(id: string, bookingId: string, fullName: string, index: number): Client {
  const [name, ...surname] = fullName.split(" ");
  return {
    id,
    bookingId,
    name,
    surname: surname.join(" "),
    dateOfBirth: `19${70 + index}-0${index + 1}-15`,
    // the birth place is known only for people born in Italy
    ...(index !== 1 && { placeOfBirth: "Forl&#236;", provinceOfBirth: "FC" }),
    stateOfBirth: index === 1 ? "Francia" : "Italia",
  };
}

export function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().substring(0, 10);
}
