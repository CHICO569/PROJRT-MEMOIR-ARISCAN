export interface Point {
    lat: number;
    lng: number;
}

// Calculate distance in meters between two points
export const calculateDistance = (p1: Point, p2: Point): number => {
    const R = 6371e3; // Earth radius in meters
    const q1 = (p1.lat * Math.PI) / 180;
    const q2 = (p2.lat * Math.PI) / 180;
    const dq = ((p2.lat - p1.lat) * Math.PI) / 180;
    const dl = ((p2.lng - p1.lng) * Math.PI) / 180;

    const a =
        Math.sin(dq / 2) * Math.sin(dq / 2) +
        Math.cos(q1) * Math.cos(q2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
};

// Check if a point is inside a polygon (Ray Casting Algorithm)
export const isPointInPolygon = (point: Point, polygon: Point[]): boolean => {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i].lat, yi = polygon[i].lng;
        const xj = polygon[j].lat, yj = polygon[j].lng;

        const intersect =
            ((yi > point.lng) !== (yj > point.lng)) &&
            (point.lat < (xj - xi) * (point.lng - yi) / (yj - yi) + xi);

        if (intersect) inside = !inside;
    }
    return inside;
};
