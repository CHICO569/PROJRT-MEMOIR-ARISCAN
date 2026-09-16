export const getDeviceId = (): string => {
    const STORAGE_KEY = 'agriscan_device_id';
    let deviceId = localStorage.getItem(STORAGE_KEY);

    if (!deviceId) {
        // Generate a simple UUID-like string
        deviceId = crypto.randomUUID
            ? crypto.randomUUID()
            : 'device_' + Math.random().toString(36).substring(2, 15) + Date.now().toString(36);

        localStorage.setItem(STORAGE_KEY, deviceId);
    }

    return deviceId;
};
