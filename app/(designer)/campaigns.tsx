import React from 'react';
import { CampaignsStudioScreen } from '../../src/components/campaigns/CampaignsStudioScreen';

export default function DesignerCampaignsScreen() {
    return (
        <CampaignsStudioScreen
            backRoute="/(designer)"
            backLabel="← Volver al Atelier Diseñadora"
            roleLabel="Diseñadora"
        />
    );
}
