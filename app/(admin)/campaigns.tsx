import React from 'react';
import { CampaignsStudioScreen } from '../../src/components/campaigns/CampaignsStudioScreen';

export default function AdminCampaignsScreen() {
    return (
        <CampaignsStudioScreen
            backRoute="/(admin)"
            backLabel="← Volver al Panel Admin"
            roleLabel="Administración"
        />
    );
}
